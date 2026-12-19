import { NextResponse } from 'next/server'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { supabaseAdmin } from '../../../../lib/supabaseAdmin'
import { frameJpeg, stripFrames, FULL_MAX_WIDTH } from '../../../../lib/coverFrames'

// Still pictures of a post's video for the app's "Choose cover" screen on Android (issue #97, Dec 19, 2026).
// The phone's own frame tool hangs on some phones, so the phone asks here and only downloads ordinary JPEGs.
//   POST {}          -> JSON { duration, frames: [{ t, jpg }] }  12 small pictures (jpg = base64), `t` = the second each one was cut at
//   POST { t: 11.4 } -> image/jpeg, the full-size picture at second t (at most 1080 wide; this is the file that becomes the cover)
// Only the POSTER of an active in-app post may ask (Edit post is for own posts). Nothing is stored: pictures are made per request.
export const runtime = 'nodejs'
export const maxDuration = 60

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ffmpegPath: string = require('ffmpeg-static')

function mp4Url(videoUrl: string) {
  // Bunny keeps MP4 renditions next to the playlist (MP4 Fallback must stay ON).
  return videoUrl.replace(/\/playlist\.m3u8.*$/, '/play_720p.mp4')
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'bad_id' }, { status: 400 })

  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'not_signed_in' }, { status: 401 })

  const admin = supabaseAdmin()
  const { data: userData, error: userErr } = await admin.auth.getUser(token)
  if (userErr || !userData.user) return NextResponse.json({ error: 'not_signed_in' }, { status: 401 })

  const { data: video } = await admin
    .from('videos')
    .select('id, source, status, video_url, creator_id')
    .eq('id', id)
    .maybeSingle()
  // Own post only: anyone else (or a post that is not live / not an in-app upload) gets "not found", the same as on the video screen.
  if (!video || video.status !== 'active' || video.source !== 'direct_upload' || video.creator_id !== userData.user.id) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  let t: number | null = null
  try {
    const body = await req.json()
    if (body && body.t !== undefined && body.t !== null) {
      const n = Number(body.t)
      if (!Number.isFinite(n) || n < 0 || n > 60 * 60) return NextResponse.json({ error: 'bad_time' }, { status: 400 })
      t = n
    }
  } catch {
    // no body = the strip
  }

  const t0 = Date.now()
  const dir = await mkdtemp(join(tmpdir(), 'cover-'))
  try {
    const src = await fetch(mp4Url(video.video_url))
    if (!src.ok) return NextResponse.json({ error: 'source_unavailable' }, { status: 502 })
    const inPath = join(dir, 'in.mp4')
    await writeFile(inPath, Buffer.from(await src.arrayBuffer()))
    const downloadMs = Date.now() - t0

    if (t !== null) {
      const jpg = await frameJpeg(ffmpegPath, inPath, t, FULL_MAX_WIDTH, 2)
      console.log('cover-frames full', JSON.stringify({ id, downloadMs, totalMs: Date.now() - t0, kb: Math.round(jpg.length / 1024) }))
      return new NextResponse(new Uint8Array(jpg), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'private, no-store' } })
    }

    const { duration, frames } = await stripFrames(ffmpegPath, inPath)
    console.log('cover-frames strip', JSON.stringify({ id, downloadMs, totalMs: Date.now() - t0, duration, count: frames.length }))
    return NextResponse.json(
      { duration, frames: frames.map((f) => ({ t: f.t, jpg: f.jpg.toString('base64') })) },
      { headers: { 'cache-control': 'private, no-store' } },
    )
  } catch (e) {
    console.error('cover-frames failed', id, e)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
