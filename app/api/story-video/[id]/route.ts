import { NextResponse } from 'next/server'
import { mkdtemp, writeFile, readFile, copyFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { supabaseAdmin } from '../../../../lib/supabaseAdmin'
import { brandVideo } from '../../../../lib/storyVideo'
import { cleanHandle, renderHandlePng, HANDLE_BOX } from '../../../../lib/storyHandle'

// Branded video for sharing a post to an Instagram Story (issue #73).
// POST with the signed-in user's token. Any signed-in person can ask for any active in-app post (Zak, Dec 13). The result is cached in the private
// `story-videos` bucket (one file per post) and the app gets a short-lived download link.
export const runtime = 'nodejs'
export const maxDuration = 300

const BUCKET = 'story-videos'
const BUILD_LIMIT_PER_HOUR = 6 // new story-video builds per person per hour (cached ones are free)
const BRAND_VERSION = 'v8' // bump when the end card or watermark changes so old files are rebuilt (v8: watermark 60% visible; v7: SporkIt watermark bottom-left over the whole clip, issue #94; v6: card at 130% again, with the poster @username)

// eslint-disable-next-line @typescript-eslint/no-require-imports
const ffmpegPath: string = require('ffmpeg-static')

function mp4Url(videoUrl: string) {
  // Bunny keeps MP4 renditions next to the playlist (MP4 Fallback must stay ON).
  return videoUrl.replace(/\/playlist\.m3u8.*$/, '/play_720p.mp4')
}

// One build per post at a time on this server instance (the app asks early AND again when Share is tapped).
type Built = { url: string; cached: boolean; timings?: Record<string, number> }
const inFlight = new Map<string, Promise<Built | { error: string; status: number }>>()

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
  if (!video || video.status !== 'active' || video.source !== 'direct_upload') {
    return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  // A blocked poster (either direction) is "not found", the same as on the video screen.
  const me = userData.user.id
  if (video.creator_id && video.creator_id !== me) {
    const { data: blk } = await admin
      .from('blocks')
      .select('id')
      .or(`and(blocker_id.eq.${me},blocked_id.eq.${video.creator_id}),and(blocker_id.eq.${video.creator_id},blocked_id.eq.${me})`)
      .limit(1)
    if (blk && blk.length > 0) return NextResponse.json({ error: 'not_found' }, { status: 404 })
  }

  // The poster's @username goes on the end card. The file name includes it, so a renamed poster gets a fresh video.
  let handle: string | null = null
  if (video.creator_id) {
    const { data: poster } = await admin.from('users').select('username').eq('id', video.creator_id).maybeSingle()
    handle = cleanHandle(poster?.username)
  }

  const path = `${BRAND_VERSION}/${id}${handle ? `-${handle}` : ''}.mp4`
  const videoUrl: string = video.video_url
  const sign = async () => {
    const { data } = await admin.storage.from(BUCKET).createSignedUrl(path, 3600)
    return data?.signedUrl ?? null
  }

  // Already made? Hand out a link (a failed sign just means the file is not there yet).
  const existing = await sign()
  if (existing) return NextResponse.json({ url: existing, cached: true })

  const running = inFlight.get(path)
  if (running) {
    const r = await running
    return 'url' in r ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status })
  }
  // A NEW build is a heavy video encode: each person may start 6 per hour (issue #81). Already-built posts never reach this point.
  // If the limit check itself cannot run (for example the SQL is not installed yet) the share still works.
  const { data: allowed, error: limitErr } = await admin.rpc('story_build_allowed', { p_user: me, p_video: id, p_limit: BUILD_LIMIT_PER_HOUR })
  if (limitErr) console.error('story-video limit check failed (building anyway)', limitErr.message)
  else if (allowed === false) return NextResponse.json({ error: 'rate_limited' }, { status: 429 })

  const job = build()
  inFlight.set(path, job)
  try {
    const r = await job
    return 'url' in r ? NextResponse.json(r) : NextResponse.json({ error: r.error }, { status: r.status })
  } finally {
    inFlight.delete(path)
  }

  async function build(): Promise<Built | { error: string; status: number }> {
  const t0 = Date.now()
  const lap: Record<string, number> = {}
  const dir = await mkdtemp(join(tmpdir(), 'story-'))
  try {
    const src = await fetch(mp4Url(videoUrl))
    if (!src.ok) return { error: 'source_unavailable', status: 502 }
    const inPath = join(dir, 'in.mp4')
    const inBuf = Buffer.from(await src.arrayBuffer())
    await writeFile(inPath, inBuf)
    lap.download = Date.now() - t0
    const cardPath = join(dir, 'card.png')
    await copyFile(join(process.cwd(), 'lib/assets/story-end-card.png'), cardPath)
    const outPath = join(dir, 'out.mp4')
    let watermarkPath: string | undefined
    try {
      watermarkPath = join(dir, 'watermark.png')
      await copyFile(join(process.cwd(), 'lib/assets/story-watermark.png'), watermarkPath)
    } catch (e) {
      watermarkPath = undefined
      console.error('story-video watermark missing (built without it)', id, e) // never block the share over the mark
    }
    let handleOpt: { path: string; x: number; y: number } | undefined
    if (handle) {
      try {
        const handlePath = join(dir, 'handle.png')
        await writeFile(handlePath, await renderHandlePng(handle))
        handleOpt = { path: handlePath, x: HANDLE_BOX.x, y: HANDLE_BOX.y }
      } catch (e) {
        console.error('story-video handle failed (card built without it)', id, e) // never block the share over the name
      }
    }
    const t1 = Date.now()
    const info = await brandVideo({ ffmpegPath, inPath, cardPath, outPath, handle: handleOpt, watermarkPath })
    lap.encode = Date.now() - t1

    const t2 = Date.now()
    const outBuf = await readFile(outPath)
    const { error: upErr } = await admin.storage
      .from(BUCKET)
      .upload(path, outBuf, { contentType: 'video/mp4', upsert: true })
    if (upErr) return { error: 'save_failed', status: 500 }
    const url = await sign()
    if (!url) return { error: 'save_failed', status: 500 }
    lap.upload = Date.now() - t2
    // Timings so we can see where the wait goes (issue #73).
    console.log('story-video timing', JSON.stringify({ id, ...lap, totalMs: Date.now() - t0, clipSec: info.duration, inKB: Math.round(inBuf.length / 1024), outKB: Math.round(outBuf.length / 1024) }))
    return { url, cached: false, timings: { ...lap, totalMs: Date.now() - t0, clipSec: info.duration, inKB: Math.round(inBuf.length / 1024), outKB: Math.round(outBuf.length / 1024) } }
  } catch (e) {
    console.error('story-video failed', id, e)
    return { error: 'failed', status: 500 }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
  }
}
