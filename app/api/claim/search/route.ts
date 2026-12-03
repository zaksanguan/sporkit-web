import { supabaseAdmin } from '../../../../lib/supabaseAdmin'

// Restaurant search for the claim form when it is opened without a restaurant (#40).
// Returns public facts only: name, tags, area, and whether it already has a verified owner.
export async function GET(request: Request) {
  const raw = new URL(request.url).searchParams.get('q') ?? ''
  const q = raw.replace(/[%_\\,()"]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)
  if (q.length < 2) return Response.json({ results: [] })

  const { data, error } = await supabaseAdmin()
    .from('restaurants')
    .select('id, name, claim_status, cuisine_tags, restaurant_locations(district, city, status)')
    .ilike('name', `%${q}%`)
    .in('status', ['active', 'claimed', 'temporarily_closed'])
    .is('merged_into', null)
    .order('name')
    .limit(8)
  if (error) return Response.json({ results: [] }, { status: 500 })

  const results = (data ?? []).map((r) => {
    const loc = (r.restaurant_locations ?? []).find((l: { status: string }) => l.status === 'active') ?? (r.restaurant_locations ?? [])[0]
    return {
      id: r.id,
      name: r.name,
      area: [loc?.district, loc?.city].filter(Boolean).join(', '),
      tags: (r.cuisine_tags ?? []).slice(0, 3),
      verified: r.claim_status === 'approved',
    }
  })
  return Response.json({ results })
}
