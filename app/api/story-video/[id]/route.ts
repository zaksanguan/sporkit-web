import { NextResponse } from 'next/server'
import { mkdtemp, writeFile, readFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { supabaseAdmin } from '../../../../lib/supabaseAdmin'
import { brandVideo } from '../../../../lib/storyVideo'

// Branded video for sharing a post to an Instagram Story (issue #73).
// POST with the signed-in user's token. Only the poster can ask. The result is cached in the private
// `story-videos` bucket (one file per post) and the app gets a short-lived download link.
export const runtime = 'nodejs'
export const maxDuration = 300

const BUCKET = 'story-videos'
const BRAND_VERSION = 'v2' // bump when the end card design changes so old files are rebuilt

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
    .select('id, creator_id, source, status, video_url')
    .eq('id', id)
    .maybeSingle()
  if (!video || video.status !== 'active' || video.source !== 'direct_upload') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }
  if (video.creator_id !== userData.user.id) return NextResponse.json({ error: 'not_yours' }, { status: 403 })

  const path = `${BRAND_VERSION}/${id}.mp4`
  const sign = async () => {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600)
    return data?.signedUrl ?? null
  }

  // Already made? Hand out a link (a failed sign just means the file is not there yet).
  const existing = await sign()
  if (existing) return NextResponse.json({ url: existing, cached: true })

  const dir = await mkdtemp(join(tmpdir(), 'story-'))
  try {
    const src = await fetch(mp4Url(video.video_url))
    if (!src.ok) return NextResponse.json({ error: 'source_unavailable' }, { status: 502 })
    const inPath = join(dir, 'in.mp4')
    await writeFile(inPath, Buffer.from(await src.arrayBuffer()))
    const cardPath = join(dir, 'card.png')
    await copyFile(join(process.cwd(), 'lib/assets/story-end-card.png'), cardPath)
    const outPath = join(dir, 'out.mp4')
    await brandVideo({ ffmpegPath, inPath, cardPath, outPath })

    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(path, await readFile(outPath), { contentType: 'video/mp4', upsert: true })
    if (upErr) return NextResponse.json({ error: 'save_failed' }, { status: 500 })
    const url = await sign()
    if (!url) return NextResponse.json({ error: 'save_failed' }, { status: 500 })
    return NextResponse.json({ url, cached: false })
  } catch (e) {
    console.error('story-video failed', id, e)
    return NextResponse.json({ error: 'failed' }, { status: 500 })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
