import { ImageResponse } from 'next/og'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { OUT_W, OUT_H } from '../../../../lib/storyVideo'

// Rough end card (Zak's Figma design replaces this).
const ORANGE = '#FF8C00'
const PAGE = '#0F0F0F'

// Read from disk (a file: fetch is not implemented on Vercel). The files are shipped via outputFileTracingIncludes.
const font = async (file: string) => {
  const buf = await readFile(join(process.cwd(), 'app/api/story/fonts', file))
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer
}

export async function endCardPng(): Promise<Buffer> {
  const [jakarta800, inter600] = await Promise.all([font('jakarta-800.woff'), font('inter-latin-600-normal.woff')])
  const res = new ImageResponse(
    (
      <div style={{ width: OUT_W, height: OUT_H, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: PAGE, fontFamily: 'Inter' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', width: 112, height: 112, borderRadius: 56, background: ORANGE }}>
          <svg width="50" height="82" viewBox="0 0 78 127" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M38.4995 0C42.968 0 45.9579 0.4931 45.9995 0.5C44.4995 4.99985 43.9995 15.5 43.9995 15.5C43.9985 15.5168 43.5 24.0034 43.9995 27.5C44.8545 30.0718 45.7997 32.0001 49.9995 35C58.5534 41.1099 70.4995 45.5001 75.9995 66.5C81.011 85.6347 68.4995 113 53.4995 122C53.3328 113.167 52.7995 94.6 51.9995 93C51.3327 92.5 49.8992 91.8002 47.4995 93L45.9995 125.5C45.6659 125.833 44.4991 126.5 42.4995 126.5L41.4995 93C41.17 92.8354 40.1265 92.5093 38.561 92.501C36.9958 92.5095 35.9526 92.8355 35.6235 93L34.6235 126.5C32.6236 126.5 31.4569 125.833 31.1235 125.5L29.6235 93C27.2236 91.8 25.7902 92.5 25.1235 93C24.3235 94.6 23.7902 113.167 23.6235 122C8.62353 113 -3.88793 85.6347 1.12352 66.5C6.62353 45.5 18.5696 41.1099 27.1235 35C31.3235 32 32.2685 30.0719 33.1235 27.5C33.6233 24.0015 33.1239 15.5072 33.1235 15.5C33.1235 15.5 32.6235 4.99985 31.1235 0.5C31.1431 0.496743 34.0832 0.00901329 38.4995 0Z" fill={PAGE} />
          </svg>
        </div>
        <div style={{ display: 'flex', marginTop: 28, fontFamily: 'Jakarta', fontSize: 72, fontWeight: 800, color: '#FFFFFF', letterSpacing: -2 }}>SporkIt</div>
        <div style={{ display: 'flex', marginTop: 18, fontFamily: 'Jakarta', fontSize: 40, fontWeight: 800, color: ORANGE, letterSpacing: -0.8 }}>Worth it? Spork it.</div>
        <div style={{ display: 'flex', marginTop: 34, fontSize: 30, fontWeight: 600, color: 'rgba(255,255,255,0.55)' }}>sporkitapp.com</div>
      </div>
    ),
    {
      width: OUT_W,
      height: OUT_H,
      fonts: [
        { name: 'Jakarta', data: jakarta800, weight: 800, style: 'normal' },
        { name: 'Inter', data: inter600, weight: 600, style: 'normal' },
      ],
    },
  )
  return Buffer.from(await res.arrayBuffer())
}
