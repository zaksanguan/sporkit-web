import { spawn } from 'node:child_process'

// Adds a branded end card to a post's video (issue #73): the clip fades into a still card for a few seconds.
// The output is always 720x1280 (9:16), 30 fps: a landscape clip is centred with dark bars so the card fits.
export const END_CARD_SECONDS = 3
export const FADE_SECONDS = 1.0
export const OUT_W = 720
export const OUT_H = 1280

// Small SporkIt mark laid over the WHOLE clip (issue #94, Zak Dec 18: bottom-left, 240 px wide in the 1080-wide card space, 75% visible).
// Positions below are in the 720x1280 output: 48/1080 and 280/1080 of the width scaled down. The PNG already holds a soft shadow so the
// white letters stay readable on bright frames. Instagram covers roughly the top and bottom 250 px of a 1080x1920 Story: this sits above its reply bar.
export const WATERMARK_W = 168 // png width in the output (the logo itself is 160 wide, the rest is shadow room)
export const WATERMARK_X = 28
export const WATERMARK_BOTTOM = 187
export const WATERMARK_OPACITY = 0.75

function run(bin: string, args: string[], timeoutMs: number): Promise<{ code: number | null; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    p.stderr.on('data', (d) => { stderr += d.toString() })
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('ffmpeg timed out')) }, timeoutMs)
    p.on('error', (e) => { clearTimeout(timer); reject(e) })
    p.on('close', (code) => { clearTimeout(timer); resolve({ code, stderr }) })
  })
}

// `ffmpeg -i file` exits with an error (no output given) but prints the facts we need on stderr.
export async function probe(ffmpegPath: string, file: string) {
  const { stderr } = await run(ffmpegPath, ['-hide_banner', '-i', file], 30_000)
  const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  if (!m) throw new Error('could not read the video duration')
  const duration = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
  const hasAudio = /Stream #\d+:\d+.*Audio:/.test(stderr)
  return { duration, hasAudio }
}

// `handle` = the poster's @username drawn as a transparent PNG (lib/storyHandle.ts) that is laid over the card at `handle.x/y`
// (card coordinates, 1080x1920) before the card is scaled down. No handle = the plain card.
export async function brandVideo(opts: {
  ffmpegPath: string
  inPath: string
  cardPath: string
  outPath: string
  handle?: { path: string; x: number; y: number }
  watermarkPath?: string // optional: no file = no mark (the clip is built as before)
}) {
  const { ffmpegPath, inPath, cardPath, outPath, handle, watermarkPath } = opts
  const { duration, hasAudio } = await probe(ffmpegPath, inPath)
  if (duration < FADE_SECONDS + 0.5) throw new Error('video too short')
  const offset = Math.max(0, duration - FADE_SECONDS).toFixed(3)
  const total = (duration - FADE_SECONDS + FADE_SECONDS + END_CARD_SECONDS).toFixed(3) // clip + card (the fade overlaps)
  const cardLen = (END_CARD_SECONDS + FADE_SECONDS).toFixed(3)

  // Input order: 0 clip, 1 card, [handle], [watermark], [silence].
  const wmIdx = handle ? 3 : 2
  const silenceIdx = wmIdx + (watermarkPath ? 1 : 0)
  const clipLen = duration.toFixed(3)
  const video =
    `[0:v]scale=${OUT_W}:${OUT_H}:force_original_aspect_ratio=decrease,pad=${OUT_W}:${OUT_H}:(ow-iw)/2:(oh-ih)/2:color=0x0F0F0F,setsar=1,fps=30,format=yuv420p${watermarkPath ? '[base]' : '[a]'};` +
    (watermarkPath
      ? `[${wmIdx}:v]scale=${WATERMARK_W}:-1,format=rgba,colorchannelmixer=aa=${WATERMARK_OPACITY}[wm];[base][wm]overlay=${WATERMARK_X}:main_h-overlay_h-${WATERMARK_BOTTOM}:format=auto,format=yuv420p[a];`
      : '') +
    (handle
      ? `[2:v]format=rgba[h];[1:v][h]overlay=${handle.x}:${handle.y}:format=auto[c];[c]scale=${OUT_W}:${OUT_H},setsar=1,fps=30,format=yuv420p[b];`
      : `[1:v]scale=${OUT_W}:${OUT_H},setsar=1,fps=30,format=yuv420p[b];`) +
    `[a][b]xfade=transition=fade:duration=${FADE_SECONDS}:offset=${offset}[v]`
  const audio = hasAudio
    ? `;[0:a]aresample=48000,afade=t=out:st=${offset}:d=${FADE_SECONDS},apad=whole_dur=${total}[aud]`
    : ''
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', inPath,
    '-loop', '1', '-framerate', '30', '-t', cardLen, '-i', cardPath,
    ...(handle ? ['-loop', '1', '-framerate', '30', '-t', cardLen, '-i', handle.path] : []),
    ...(watermarkPath ? ['-loop', '1', '-framerate', '30', '-t', clipLen, '-i', watermarkPath] : []),
    ...(hasAudio ? [] : ['-f', 'lavfi', '-t', total, '-i', 'anullsrc=r=48000:cl=stereo']),
    '-filter_complex', video + audio,
    '-map', '[v]', '-map', hasAudio ? '[aud]' : `${silenceIdx}:a`,
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'veryfast', '-crf', '21', '-pix_fmt', 'yuv420p', '-r', '30',
    '-c:a', 'aac', '-b:a', '128k', '-ar', '48000',
    '-t', total,
    '-movflags', '+faststart',
    outPath,
  ]
  const { code, stderr } = await run(ffmpegPath, args, 240_000)
  if (code !== 0) throw new Error(`ffmpeg failed (${code}): ${stderr.slice(-400)}`)
  return { duration, hasAudio }
}
