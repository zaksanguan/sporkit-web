import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ImageResponse } from 'next/og'

// The poster's @username on the story end card (issue #73, Figma 1808:34316): Plus Jakarta Sans Regular 32 px,
// white at 55%, centred, in a box 427x40 that sits at (327, 1236) on the 1080x1920 card, under the web address.
// The card picture is the Figma frame scaled 130% around its centre (Zak approved the bigger size), so the box, the
// text size and the spacing are scaled the same way: box 555x52 at (263, 1319), 41.6 px text.
// ffmpeg's drawtext is not in the bundled ffmpeg, so the text is drawn here as a transparent PNG and laid over the card.
export const CARD_SCALE = 1.3
export const HANDLE_BOX = { x: 263, y: 1319, w: 555, h: 52 }

// Only plain usernames are shown (letters, digits, underscore, dot); anything else leaves the card without a handle.
export function cleanHandle(username: unknown): string | null {
  if (typeof username !== 'string') return null
  const u = username.replace(/^@/, '')
  return /^[A-Za-z0-9_.]{1,30}$/.test(u) ? u : null
}

let fontData: ArrayBuffer | null = null
async function font(): Promise<ArrayBuffer> {
  if (!fontData) {
    const buf = await readFile(join(process.cwd(), 'lib/assets/plus-jakarta-sans-latin-400.woff'))
    fontData = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
  }
  return fontData
}

export async function renderHandlePng(handle: string): Promise<Buffer> {
  const element = {
    type: 'div',
    props: {
      style: {
        display: 'flex',
        width: HANDLE_BOX.w,
        height: HANDLE_BOX.h,
        alignItems: 'center',
        justifyContent: 'center',
        fontFamily: 'Plus Jakarta Sans',
        fontSize: 32 * CARD_SCALE,
        letterSpacing: -0.096 * CARD_SCALE,
        color: 'rgba(255,255,255,0.55)',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      },
      children: `@${handle}`,
    },
  }
  const res = new ImageResponse(element as unknown as React.ReactElement, {
    width: HANDLE_BOX.w,
    height: HANDLE_BOX.h,
    fonts: [{ name: 'Plus Jakarta Sans', data: await font(), weight: 400, style: 'normal' }],
  })
  return Buffer.from(await res.arrayBuffer())
}
