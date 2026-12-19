import { spawn } from 'node:child_process'
import { probe } from './storyVideo'

// Still pictures from a post's video for the app's "Choose cover" screen (issue #97, Dec 19, 2026).
// Why this exists: on some Android phones (Samsung Note 10, Android 12) the phone's own frame tool never answers for the Bunny video
// and every call that hangs jams the phone's media system. So the phone asks us and only downloads ordinary JPEG pictures.
// The times match the app's own rule (hooks/useVideoFrames.ts `timeFor`): frame i of N sits in the middle of the i-th slice.
export const STRIP_COUNT = 12
export const STRIP_WIDTH = 360 // small pictures for the strip
export const FULL_MAX_WIDTH = 1080 // the file that becomes the cover (a 720 wide source is never enlarged)

export function frameTimes(duration: number, count = STRIP_COUNT): number[] {
  const out: number[] = []
  for (let i = 0; i < count; i++) {
    const t = (duration * (i + 0.5)) / count
    out.push(Number(Math.max(0, Math.min(t, Math.max(0, duration - 0.1))).toFixed(3)))
  }
  return out
}

function runJpeg(bin: string, args: string[], timeoutMs: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    const chunks: Buffer[] = []
    let stderr = ''
    p.stdout.on('data', (d: Buffer) => chunks.push(d))
    p.stderr.on('data', (d) => { stderr += d.toString() })
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new Error('ffmpeg timed out')) }, timeoutMs)
    p.on('error', (e) => { clearTimeout(timer); reject(e) })
    p.on('close', (code) => {
      clearTimeout(timer)
      const buf = Buffer.concat(chunks)
      if (code !== 0 || buf.length < 100) reject(new Error(`ffmpeg frame failed (${code}): ${stderr.slice(-300)}`))
      else resolve(buf)
    })
  })
}

// One JPEG at time `t` (seconds). `-ss` before `-i` jumps to the nearest key frame and then decodes up to `t`: exact enough and fast on a local file.
export function frameJpeg(ffmpegPath: string, inPath: string, t: number, maxWidth: number, quality: number): Promise<Buffer> {
  return runJpeg(
    ffmpegPath,
    [
      '-hide_banner', '-loglevel', 'error',
      '-ss', String(Math.max(0, t)),
      '-i', inPath,
      '-frames:v', '1',
      '-vf', `scale='min(${maxWidth},iw)':-2`,
      '-q:v', String(quality), // 2 = best, 31 = worst
      '-f', 'image2pipe', '-c:v', 'mjpeg', 'pipe:1',
    ],
    30_000,
  )
}

// All strip pictures, a few at a time so one request does not hog the server.
export async function stripFrames(ffmpegPath: string, inPath: string, count = STRIP_COUNT) {
  const { duration } = await probe(ffmpegPath, inPath)
  const times = frameTimes(duration, count)
  const frames: { t: number; jpg: Buffer }[] = new Array(times.length)
  let next = 0
  const worker = async () => {
    while (next < times.length) {
      const i = next++
      frames[i] = { t: times[i], jpg: await frameJpeg(ffmpegPath, inPath, times[i], STRIP_WIDTH, 5) }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return { duration, frames }
}
