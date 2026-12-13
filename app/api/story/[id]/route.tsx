import { ImageResponse } from 'next/og'
import { supabase } from '../../../../lib/supabase'
import { resolveThumbnail } from '../../../../lib/thumbnail'

// The 9:16 card (1080x1920) the app hands to Instagram / Facebook Stories (issue #73).
// Instagram covers about the top 250 px and bottom 340 px of a Story with its own buttons, so the text stays in between.
const W = 1080
const H = 1920
const ORANGE = '#FF8C00'
const PAGE = '#0F0F0F'

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { data } = await supabase
    .from('videos')
    .select('thumbnail_url, dish_name, restaurant:restaurants(name)')
    .eq('id', id)
    .eq('status', 'active')
    .maybeSingle()
  if (!data) return new Response('Not found', { status: 404 })

  const rest = Array.isArray(data.restaurant) ? data.restaurant[0] : data.restaurant
  const restaurantName = (rest as { name: string } | null)?.name ?? ''
  const dish = data.dish_name?.trim() || ''
  const title = dish || restaurantName || 'SporkIt'
  const subtitle = dish && restaurantName ? restaurantName : ''
  const thumb = await resolveThumbnail(data.thumbnail_url)

  return new ImageResponse(
    (
      <div style={{ width: W, height: H, display: 'flex', flexDirection: 'column', background: PAGE, position: 'relative' }}>
        {/* the dish picture fills the top, fading into the page colour */}
        <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: W, height: 1240 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={thumb.url} width={W} height={1240} style={{ objectFit: 'cover', width: W, height: 1240 }} alt="" />
        </div>
        <div style={{ display: 'flex', position: 'absolute', top: 0, left: 0, width: W, height: 1240, backgroundImage: `linear-gradient(to bottom, rgba(15,15,15,0.55) 0%, rgba(15,15,15,0) 25%, rgba(15,15,15,0) 55%, ${PAGE} 100%)` }} />

        {/* logo, below the top strip Instagram covers */}
        <div style={{ display: 'flex', alignItems: 'center', position: 'absolute', top: 270, left: 72 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', width: 84, height: 84, borderRadius: 42, background: ORANGE }}>
            <svg width="38" height="62" viewBox="0 0 78 127" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path d="M38.4995 0C42.968 0 45.9579 0.4931 45.9995 0.5C44.4995 4.99985 43.9995 15.5 43.9995 15.5C43.9985 15.5168 43.5 24.0034 43.9995 27.5C44.8545 30.0718 45.7997 32.0001 49.9995 35C58.5534 41.1099 70.4995 45.5001 75.9995 66.5C81.011 85.6347 68.4995 113 53.4995 122C53.3328 113.167 52.7995 94.6 51.9995 93C51.3327 92.5 49.8992 91.8002 47.4995 93L45.9995 125.5C45.6659 125.833 44.4991 126.5 42.4995 126.5L41.4995 93C41.17 92.8354 40.1265 92.5093 38.561 92.501C36.9958 92.5095 35.9526 92.8355 35.6235 93L34.6235 126.5C32.6236 126.5 31.4569 125.833 31.1235 125.5L29.6235 93C27.2236 91.8 25.7902 92.5 25.1235 93C24.3235 94.6 23.7902 113.167 23.6235 122C8.62353 113 -3.88793 85.6347 1.12352 66.5C6.62353 45.5 18.5696 41.1099 27.1235 35C31.3235 32 32.2685 30.0719 33.1235 27.5C33.6233 24.0015 33.1239 15.5072 33.1235 15.5C33.1235 15.5 32.6235 4.99985 31.1235 0.5C31.1431 0.496743 34.0832 0.00901329 38.4995 0Z" fill="#0F0F0F" />
            </svg>
          </div>
          <div style={{ display: 'flex', marginLeft: 16, fontSize: 64, fontWeight: 800, color: '#FFFFFF', letterSpacing: -1.5 }}>SporkIt</div>
        </div>

        {/* dish, restaurant and tagline, inside the safe area */}
        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 72, right: 72, top: 1130 }}>
          <div style={{ display: 'flex', fontSize: 92, fontWeight: 800, color: '#FFFFFF', lineHeight: 1.08, letterSpacing: -2, lineClamp: 2 }}>{title}</div>
          {subtitle ? (
            <div style={{ display: 'flex', marginTop: 20, fontSize: 52, fontWeight: 600, color: 'rgba(255,255,255,0.7)', lineClamp: 1 }}>{subtitle}</div>
          ) : null}
          <div style={{ display: 'flex', marginTop: 44, fontSize: 60, fontWeight: 800, color: ORANGE }}>Worth it? Spork it.</div>
        </div>

        {/* address text (a Story cannot always carry a tappable link) */}
        <div style={{ display: 'flex', position: 'absolute', left: 72, bottom: 400, fontSize: 40, fontWeight: 600, color: 'rgba(255,255,255,0.45)' }}>sporkitapp.com</div>
      </div>
    ),
    { width: W, height: H, headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' } },
  )
}
