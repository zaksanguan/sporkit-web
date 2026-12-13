import { storyCard } from '../card'
import { supabase } from '../../../../lib/supabase'
import { resolveThumbnail } from '../../../../lib/thumbnail'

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
  const thumb = await resolveThumbnail(data.thumbnail_url)

  return storyCard({ thumbUrl: thumb.url, dish, restaurant: restaurantName })
}
