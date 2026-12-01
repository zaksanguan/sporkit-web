import { requireAdmin } from '../../lib/admin/session'
import { supabaseAdmin } from '../../lib/supabaseAdmin'
import Shell from './Shell'
import { loadUserStats, parsePeriod } from './userStats'
import type { Snapshot } from './status'
import type { YoutubeItem } from './YoutubePage'
import type { PendingItem } from './PendingPage'
import type { PlaceItem } from './PlacesPage'
import type { LeftoverItem } from './LeftoversPage'

export const dynamic = 'force-dynamic'

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  await requireAdmin()
  const { days } = await searchParams
  const stats = await loadUserStats(parsePeriod(days))
  const { data } = await supabaseAdmin()
    .from('admin_snapshots')
    .select('service,title,value,level,detail,checked_at')
    .order('title')
  // Broken YouTube videos (still live) and the ones hidden from this page; empty if the list cannot be read.
  const yt = await supabaseAdmin().rpc('admin_youtube_list')
  // Seeded YouTube videos waiting for approval; empty if the list cannot be read (for example before the SQL was run).
  const pend = await supabaseAdmin().rpc('admin_pending_list')
  // Restaurants the weekly Google check flagged and Zak has not decided on; empty if the list cannot be read.
  const places = await supabaseAdmin().rpc('admin_place_report')
  // Storage files that nothing in the database points to (report only); empty if the list cannot be read.
  const left = await supabaseAdmin().rpc('admin_leftover_files')
  return <Shell snapshots={(data ?? []) as Snapshot[]} stats={stats} youtube={(yt.error ? [] : yt.data ?? []) as YoutubeItem[]} pending={(pend.error ? [] : pend.data ?? []) as PendingItem[]} places={(places.error ? [] : places.data ?? []) as PlaceItem[]} leftovers={(left.error ? [] : left.data ?? []) as LeftoverItem[]} />
}
