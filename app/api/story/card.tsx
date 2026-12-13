import { ImageResponse } from 'next/og'

// The 9:16 card (1080x1920) the app hands to Instagram / Facebook Stories (issue #73).
// Instagram covers about the top 250 px and bottom 340 px of a Story with its own buttons,
// so everything sits in one block centred between those two strips.
const W = 1080
const H = 1920
const ORANGE = '#FF8C00'
const PAGE = '#0F0F0F'
const SIDE = 72
const PHOTO_W = W - SIDE * 2 // 936
const PHOTO_H = 760

const font = (file: string) => fetch(new URL(`./fonts/${file}`, import.meta.url)).then((r) => r.arrayBuffer())

export type StoryCardInput = { thumbUrl: string; dish: string; restaurant: string }

export async function storyCard({ thumbUrl, dish, restaurant }: StoryCardInput) {
  const [jakarta800, inter600, inter800] = await Promise.all([
    font('jakarta-800.woff'),
    font('inter-latin-600-normal.woff'),
    font('inter-latin-800-normal.woff'),
  ])
  const title = dish || restaurant || 'SporkIt'
  const subtitle = dish && restaurant ? restaurant : ''

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          // the strips Instagram covers: top 250, bottom 340
          paddingTop: 250,
          paddingBottom: 340,
          paddingLeft: SIDE,
          paddingRight: SIDE,
          background: PAGE,
          backgroundImage: 'radial-gradient(circle at 50% 18%, rgba(255,140,0,0.16) 0%, rgba(255,140,0,0) 55%)',
          fontFamily: 'Inter',
        }}
      >
        {/* brand */}
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 36 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', width: 76, height: 76, borderRadius: 38, background: ORANGE }}>
            <svg width="34" height="56" viewBox="0 0 78 127" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M38.4995 0C42.968 0 45.9579 0.4931 45.9995 0.5C44.4995 4.99985 43.9995 15.5 43.9995 15.5C43.9985 15.5168 43.5 24.0034 43.9995 27.5C44.8545 30.0718 45.7997 32.0001 49.9995 35C58.5534 41.1099 70.4995 45.5001 75.9995 66.5C81.011 85.6347 68.4995 113 53.4995 122C53.3328 113.167 52.7995 94.6 51.9995 93C51.3327 92.5 49.8992 91.8002 47.4995 93L45.9995 125.5C45.6659 125.833 44.4991 126.5 42.4995 126.5L41.4995 93C41.17 92.8354 40.1265 92.5093 38.561 92.501C36.9958 92.5095 35.9526 92.8355 35.6235 93L34.6235 126.5C32.6236 126.5 31.4569 125.833 31.1235 125.5L29.6235 93C27.2236 91.8 25.7902 92.5 25.1235 93C24.3235 94.6 23.7902 113.167 23.6235 122C8.62353 113 -3.88793 85.6347 1.12352 66.5C6.62353 45.5 18.5696 41.1099 27.1235 35C31.3235 32 32.2685 30.0719 33.1235 27.5C33.6233 24.0015 33.1239 15.5072 33.1235 15.5C33.1235 15.5 32.6235 4.99985 31.1235 0.5C31.1431 0.496743 34.0832 0.00901329 38.4995 0Z" fill={PAGE} />
            </svg>
          </div>
          <div style={{ display: 'flex', marginLeft: 18, fontFamily: 'Jakarta', fontSize: 58, fontWeight: 800, color: '#FFFFFF', letterSpacing: -1.5 }}>SporkIt</div>
        </div>

        {/* the dish */}
        <div style={{ display: 'flex', width: PHOTO_W, height: PHOTO_H, borderRadius: 44, overflow: 'hidden', background: '#1A1A1A' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumbUrl} width={PHOTO_W} height={PHOTO_H} style={{ objectFit: 'cover', width: PHOTO_W, height: PHOTO_H }} alt="" />
        </div>

        {/* names */}
        <div style={{ display: 'flex', marginTop: 44, fontSize: 80, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.06, letterSpacing: -2, lineClamp: 2 }}>{title}</div>
        {subtitle ? (
          <div style={{ display: 'flex', marginTop: 14, fontSize: 44, fontWeight: 600, color: 'rgba(255,255,255,0.6)', lineClamp: 1 }}>{subtitle}</div>
        ) : null}

        {/* tagline + address */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 40, paddingTop: 32, borderTop: '2px solid rgba(255,255,255,0.12)' }}>
          <div style={{ display: 'flex', fontFamily: 'Jakarta', fontSize: 54, fontWeight: 800, color: ORANGE, letterSpacing: -1 }}>Worth it? Spork it.</div>
          <div style={{ display: 'flex', fontSize: 34, fontWeight: 600, color: 'rgba(255,255,255,0.45)' }}>sporkitapp.com</div>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: 'Jakarta', data: jakarta800, weight: 800, style: 'normal' },
        { name: 'Inter', data: inter600, weight: 600, style: 'normal' },
        { name: 'Inter', data: inter800, weight: 800, style: 'normal' },
      ],
      headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' },
    },
  )
}
