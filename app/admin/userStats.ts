import { supabaseAdmin } from '../../lib/supabaseAdmin'
import { loadStoreDownloads, type StoreDownloads } from '../../lib/admin/appleDownloads'

// Numbers for the Users tab, read live from our own tables (service role, server only). Bangkok days.
// Period choices for the Users tab: 7, 30 or 90 days, or all time (no previous period then).
export type Period = 7 | 30 | 90 | 'all'
export function parsePeriod(v: string | undefined): Period {
  return v === '30' ? 30 : v === '90' ? 90 : v === 'all' ? 'all' : 7
}
export type Windows = { today: number; period: number; prev: number | null }
// One waiting item in the summary card: a report or a restaurant claim.
export type WaitItem = { kind: 'report' | 'claim'; id: string; title: string; detail: string; ageDays: number | null; link: { label: string; url: string } | null }
const REASON_WORDS: Record<string, string> = {
  other: 'Something else / not food related', inappropriate_content: 'Inappropriate content', wrong_info: 'Wrong restaurant or location', closed: 'Permanently closed',
  dish_unavailable: 'No longer on the menu', spam: 'Spam', video_unavailable: "Video won't play", fake_spork: 'Fake or paid reviews', harassment: 'Harassment',
}
// One claim to decide on the Users tab. requestId is null for an app claim that has no proof yet (nothing to approve).
export type ClaimItem = {
  requestId: string | null; restaurantId: string | null; restaurantName: string; address: string | null; liveVideos: number
  requesterName: string | null; requesterRole: string | null; contact: string | null; proofType: string | null; notes: string | null
  ageDays: number | null; linkedUsername: string | null; proofUrl: string | null; restaurantClaimStatus: string | null
}
// One report to decide on the Users tab (the Reports page). watchUrl only for videos (the website has no page for the other kinds).
export type ReportItem = {
  id: string; contentType: string; title: string; reason: string; notes: string | null; reporter: string | null
  ageDays: number | null; watchUrl: string | null; hiddenNote: string | null
}
export type UserStats = {
  period: Period
  people: Windows & { total: number; owners: number; pushIos: number; pushAndroid: number }
  posting: Windows & { posters: number; full: number; fullUsers: number }
  sporking: Windows & { reviews: number; full: number; fullUsers: number }
  viewing: Windows
  // null = the install numbers could not be read (SQL not run yet): the card then says so instead of showing zeros.
  downloads: StoreDownloads
  installs: (Windows & { total: number; ios: number; android: number }) | null
  // null = the story-share numbers could not be read (SQL not run yet): the card then says so instead of showing zeros.
  storyShares: (Windows & { total: number; instagram: number; facebook: number }) | null
  health: { claims: number; claimsOldestDays: number | null; reports: number; reportsOldestDays: number | null; level: 'fine' | 'watch' | 'act'; list: WaitItem[]; claimItems: ClaimItem[]; reportItems: ReportItem[] }
  error?: string
}

const DAY = 86400000

// Same rules as the checker (sporkit-app supabase/functions/admin-check/status.ts). Change both together.
// Claim: Watch after 1 day, Act now after 5. Report: Watch after 1 day, Act now after 3.
type Lvl = 'fine' | 'watch' | 'act'
const ageLevel = (d: number | null, watchAt: number, actAt: number): Lvl => (d === null ? 'fine' : d >= actAt ? 'act' : d >= watchAt ? 'watch' : 'fine')
export function waitingLevel(claimDays: number | null, reportDays: number | null): Lvl {
  const a = ageLevel(claimDays, 1, 5)
  const b = ageLevel(reportDays, 1, 3)
  return a === 'act' || b === 'act' ? 'act' : a === 'watch' || b === 'watch' ? 'watch' : 'fine'
}
// Claims waiting = every undecided web claim request PLUS app claims that have no request yet (a restaurant with both counts once).
// Same rule as the checker (sporkit-app supabase/functions/admin-check/status.ts claimsWaiting). Change both together.
export function claimsWaiting(
  requests: { restaurant_id: string | null; created_at: string }[],
  restaurants: { id: string; claimed_at: string | null; updated_at: string | null }[],
): { count: number; oldest: string | null } {
  const covered = new Set(requests.map((r) => r.restaurant_id).filter((x): x is string => !!x))
  const times: string[] = requests.map((r) => r.created_at)
  let count = requests.length
  for (const r of restaurants) {
    if (covered.has(r.id)) continue
    count += 1
    const t = r.claimed_at ?? r.updated_at
    if (t) times.push(t)
  }
  times.sort((a, b) => Date.parse(a) - Date.parse(b))
  return { count, oldest: times[0] ?? null }
}
const bangkokDayStart = (now: number) => Math.floor((now + 7 * 3600 * 1000) / DAY) * DAY - 7 * 3600 * 1000

export async function loadUserStats(period: Period = 7): Promise<UserStats> {
  const db = supabaseAdmin()
  const now = Date.now()
  const t0 = bangkokDayStart(now)
  const w0 = period === 'all' ? 0 : now - period * DAY
  const p0 = period === 'all' ? null : now - 2 * period * DAY
  const iso = (ms: number) => new Date(ms).toISOString()

  // One dropped connection must not blank the whole tab: each read is tried up to 5 times, a little longer apart each time (about 6 s in all).
  // The error text can be empty on a dropped connection, so the reason falls back to the code or status.
  const why = (e: any) => e?.message || e?.code || e?.details || (e?.status ? `status ${e.status}` : 'no details (connection dropped?)')
  async function attempt<T>(table: string, run: () => PromiseLike<{ error: any } & T>): Promise<{ error: any } & T> {
    let last: ({ error: any } & T) | null = null
    for (let i = 0; i < 5; i++) {
      try {
        const r = await run()
        if (!r.error) return r
        last = r
      } catch (e) {
        last = { error: e } as { error: any } & T
      }
      if (i < 4) await new Promise((res) => setTimeout(res, 600 * (i + 1)))
    }
    throw new Error(`${table}: ${why(last?.error)}`)
  }
  async function count(table: string, col: string, build?: (q: any) => any, from?: number, to?: number): Promise<number> {
    const r: any = await attempt(table, () => {
      let q: any = db.from(table).select('*', { count: 'exact', head: true })
      if (from !== undefined) q = q.gte(col, iso(from))
      if (to !== undefined) q = q.lt(col, iso(to))
      if (build) q = build(q)
      return q
    })
    return r.count ?? 0
  }
  // Read every row in the window, 1000 at a time (the database caps one answer at 1000 rows).
  async function fetchAll(table: string, cols: string, build: (q: any) => any): Promise<{ data: any[] }> {
    const out: any[] = []
    for (let from = 0; from < 20000; from += 1000) {
      const { data } = await attempt<{ data: any[] | null }>(table, () => build(db.from(table).select(cols)).order('created_at', { ascending: true }).range(from, from + 999))
      out.push(...(data ?? []))
      if ((data ?? []).length < 1000) break
    }
    return { data: out }
  }
  const windows = (table: string, build?: (q: any) => any) =>
    Promise.all([count(table, 'created_at', build, t0), count(table, 'created_at', build, w0), p0 === null ? Promise.resolve(null) : count(table, 'created_at', build, p0, w0)])
      .then(([today, per, prev]) => ({ today, period: per, prev }))

  const uploads = (q: any) => q.eq('source', 'direct_upload').in('status', ['active', 'pending'])
  const activeSporks = (q: any) => q.eq('status', 'active')
  const oldestDays = (iso0: string | undefined) => (iso0 ? Math.max(0, Math.floor((now - Date.parse(iso0)) / DAY)) : null)

  try {
    const [people, total, owners, pushIos, pushAndroid, posting, posterRows, sporking, sporkRows, viewing, claims, reports] = await Promise.all([
      windows('users'),
      count('users', 'created_at'),
      count('users', 'created_at', (q) => q.eq('role', 'restaurant_owner')),
      count('push_tokens', 'updated_at', (q) => q.eq('platform', 'ios')),
      count('push_tokens', 'updated_at', (q) => q.eq('platform', 'android')),
      windows('videos', uploads),
      fetchAll('videos', 'id, creator_id, description, dish_name, restaurant_id, cuisine_tags, protein_tags, meal_tags', (q) => q.eq('source', 'direct_upload').in('status', ['active', 'pending']).gte('created_at', iso(w0))),
      windows('sporks', activeSporks),
      fetchAll('sporks', 'user_id, video_id, dish_name, reasons, notes', (q) => q.eq('status', 'active').gte('created_at', iso(w0))),
      windows('video_views'),
      db.from('restaurants').select('id, name, claimed_by, claimed_at, updated_at').eq('claim_status', 'pending').order('claimed_at', { ascending: true }).limit(500),
      db.from('reports').select('created_at', { count: 'exact' }).eq('status', 'pending').order('created_at', { ascending: true }).limit(1),
    ])
    // Installs come from the anonymous app events through one SQL function; a failure here must not blank the whole tab.
    let installs: UserStats['installs'] = null
    try {
      const { data: inst, error: instErr } = await db.rpc('admin_install_stats', { p_today: iso(t0), p_from: iso(w0), p_prev_from: p0 === null ? null : iso(p0) })
      if (!instErr && inst) installs = { today: inst.today ?? 0, period: inst.period ?? 0, prev: inst.prev ?? null, total: inst.total ?? 0, ios: inst.ios ?? 0, android: inst.android ?? 0 }
    } catch { installs = null }
    // Story shares (#81): anonymous `story_shared` events through one SQL function; a failure here must not blank the tab.
    let storyShares: UserStats['storyShares'] = null
    try {
      const { data: ss, error: ssErr } = await db.rpc('admin_story_share_stats', { p_today: iso(t0), p_from: iso(w0), p_prev_from: p0 === null ? null : iso(p0) })
      if (!ssErr && ss) storyShares = { today: ss.today ?? 0, period: ss.period ?? 0, prev: ss.prev ?? null, total: ss.total ?? 0, instagram: ss.instagram ?? 0, facebook: ss.facebook ?? 0 }
    } catch { storyShares = null }
    // Store downloads (Apple now, Google later). Days are Bangkok dates.
    const bkk = (ms: number) => new Date(ms + 7 * 3600 * 1000).toISOString().slice(0, 10)
    const downloads = await loadStoreDownloads(period === 'all' ? '1970-01-01' : bkk(w0), bkk(now))
    const posters = new Set((posterRows.data ?? []).map((r: { creator_id: string | null }) => r.creator_id)).size
    // Flavor ratings for the videos in the window, read in small chunks (long id lists break the request address).
    type Flav = { user_id: string; video_id: string; source: string; sweet_salty: number | null; mild_spicy: number | null; bland_savory: number | null; mellow_sour: number | null; light_rich: number | null }
    async function flavorsFor(videoIds: string[]): Promise<Flav[]> {
      const out: Flav[] = []
      const ids = Array.from(new Set(videoIds))
      for (let i = 0; i < ids.length; i += 100) {
        const { data } = await attempt<{ data: any[] | null }>('flavor_ratings', () => db.from('flavor_ratings').select('user_id, video_id, source, sweet_salty, mild_spicy, bland_savory, mellow_sour, light_rich').in('video_id', ids.slice(i, i + 100)))
        out.push(...((data ?? []) as Flav[]))
      }
      return out
    }
    const pairs = (f: Flav) => [f.sweet_salty, f.mild_spicy, f.bland_savory, f.mellow_sour, f.light_rich].filter((x) => x !== null).length
    const filled = (t: string | null) => (t ?? '').trim().length > 0
    const has = (a: string[] | null) => (a?.length ?? 0) > 0

    type PostRow = { id: string; creator_id: string | null; description: string | null; dish_name: string | null; restaurant_id: string | null; cuisine_tags: string[] | null; protein_tags: string[] | null; meal_tags: string[] | null }
    const postRows = (posterRows.data ?? []) as PostRow[]
    const postFlav = await flavorsFor(postRows.map((r) => r.id))
    const postFlavOk = new Set(postFlav.filter((f) => f.source === 'post' && pairs(f) >= 1).map((f) => f.video_id))
    const fullPosts = postRows.filter((r) => filled(r.description) && filled(r.dish_name) && !!r.restaurant_id && has(r.cuisine_tags) && has(r.protein_tags) && has(r.meal_tags) && postFlavOk.has(r.id))
    const fullPostUsers = new Set(fullPosts.map((r) => r.creator_id)).size

    type SporkRow = { user_id: string; video_id: string | null; dish_name: string | null; reasons: string[] | null; notes: string | null }
    const sRows = (sporkRows.data ?? []) as SporkRow[]
    const withText = sRows.filter((r) => has(r.reasons) && filled(r.notes))
    const sFlav = await flavorsFor(withText.map((r) => r.video_id).filter((x): x is string => !!x))
    const hasFlavor = new Set(sFlav.filter((f) => pairs(f) >= 1).map((f) => `${f.user_id}:${f.video_id}`))
    const fullReviews = withText.filter((r) => !filled(r.dish_name) || (!!r.video_id && hasFlavor.has(`${r.user_id}:${r.video_id}`)))
    const fullReviewUsers = new Set(fullReviews.map((r) => r.user_id)).size
    const reviews = (sporkRows.data ?? []).filter((r: { reasons: string[] | null; notes: string | null }) => (r.reasons?.length ?? 0) > 0 || (r.notes ?? '').trim().length > 0).length
    // The waiting list: every pending report and claim, oldest first, with a link to look at it.
    const list: WaitItem[] = []
    const { data: rep } = await db.from('reports').select('id, reporter_id, content_type, content_id, reason, notes, created_at').eq('status', 'pending').order('created_at', { ascending: true }).limit(50)
    const repRows = (rep ?? []) as any[]
    const idsOf = (t: string) => repRows.filter((r) => r.content_type === t).map((r) => r.content_id)
    const vinfo = new Map<string, { name: string; status: string | null }>()
    if (idsOf('video').length) {
      const { data: vv } = await db.from('videos').select('id, status, dish_name, restaurant:restaurants(name)').in('id', idsOf('video'))
      for (const v of (vv ?? []) as any[]) vinfo.set(v.id, { name: [v.dish_name, v.restaurant?.name].filter(Boolean).join(' at ') || 'Video', status: v.status ?? null })
    }
    const rinfo = new Map<string, string>()
    if (idsOf('restaurant').length) {
      const { data: rr } = await db.from('restaurants').select('id, name').in('id', idsOf('restaurant'))
      for (const r of (rr ?? []) as any[]) rinfo.set(r.id, r.name)
    }
    const sinfo = new Map<string, string>()
    if (idsOf('spork').length) {
      const { data: ss } = await db.from('sporks').select('id, restaurant:restaurants(name)').in('id', idsOf('spork'))
      for (const r of (ss ?? []) as any[]) sinfo.set(r.id, r.restaurant?.name ?? '')
    }
    const userIds = [...new Set([...idsOf('user'), ...repRows.map((r) => r.reporter_id).filter(Boolean)])] as string[]
    const uinfo = new Map<string, string>()
    if (userIds.length) {
      const { data: uu } = await db.from('users').select('id, username').in('id', userIds)
      for (const u of (uu ?? []) as any[]) uinfo.set(u.id, u.username)
    }
    const reportItems: ReportItem[] = []
    for (const r of repRows) {
      const t = r.content_type as string
      let title = `Report about a ${t}`
      let hiddenNote: string | null = null
      if (t === 'video') {
        const v = vinfo.get(r.content_id)
        title = v ? v.name : 'Video (no longer found)'
        if (!v) hiddenNote = 'This video no longer exists.'
        else if (v.status && v.status !== 'active') hiddenNote = v.status === 'removed' ? 'This video is already hidden.' : `This video is not live (status: ${v.status}).`
      } else if (t === 'restaurant') title = rinfo.get(r.content_id) ?? 'Restaurant (no longer found)'
      else if (t === 'user') title = uinfo.get(r.content_id) ? '@' + uinfo.get(r.content_id) : 'User (no longer found)'
      else if (t === 'spork') title = sinfo.has(r.content_id) ? `Review of ${sinfo.get(r.content_id) || 'a place'}` : 'Review (no longer found)'
      reportItems.push({
        id: r.id, contentType: t, title, reason: REASON_WORDS[r.reason] ?? r.reason, notes: r.notes ?? null,
        reporter: r.reporter_id && uinfo.get(r.reporter_id) ? '@' + uinfo.get(r.reporter_id) : null,
        ageDays: oldestDays(r.created_at), watchUrl: t === 'video' ? `https://sporkitapp.com/video/${r.content_id}` : null, hiddenNote,
      })
    }
    for (const r of repRows) {
      const what = r.content_type === 'video' ? vinfo.get(r.content_id)?.name ?? 'Video (no longer found)' : `Report about a ${r.content_type}`
      list.push({
        kind: 'report', id: r.id, title: what,
        detail: (REASON_WORDS[r.reason] ?? r.reason) + (r.notes ? ` - "${String(r.notes).slice(0, 120)}"` : ''),
        ageDays: oldestDays(r.created_at),
        link: r.content_type === 'video' ? { label: 'Watch video', url: `https://sporkitapp.com/video/${r.content_id}` } : null,
      })
    }
    // Claims: web requests nobody decided yet (supabase/sql/admin_claims.sql; before that SQL is run only app claims are counted)
    // plus app claims that have no request yet. Shown as cards with Approve / Reject (ClaimsPanel), not in the waiting list above.
    const reqRes = await db.rpc('admin_claims_list')
    const reqRows = (reqRes.error ? [] : reqRes.data ?? []) as any[]
    const pendingRests = (claims.data ?? []) as { id: string; name: string; claimed_by: string | null; claimed_at: string | null; updated_at: string | null }[]
    const waitingClaims = claimsWaiting(reqRows.map((r) => ({ restaurant_id: r.restaurant_id, created_at: r.created_at })), pendingRests)
    const claimItems: ClaimItem[] = []
    for (const r of reqRows) {
      let proofUrl: string | null = null
      if (r.proof_path) {
        const { data: signed } = await db.storage.from('claim-proofs').createSignedUrl(r.proof_path, 3600)
        proofUrl = signed?.signedUrl ?? null
      }
      claimItems.push({
        requestId: r.request_id, restaurantId: r.restaurant_id, restaurantName: r.restaurant_name, address: r.address ?? null, liveVideos: Number(r.live_videos ?? 0),
        requesterName: r.requester_name ?? null, requesterRole: r.requester_role ?? null, contact: r.contact ?? null, proofType: r.proof_type ?? null, notes: r.notes ?? null,
        ageDays: oldestDays(r.created_at), linkedUsername: r.linked_username ?? null, proofUrl, restaurantClaimStatus: r.restaurant_claim_status ?? null,
      })
    }
    const covered = new Set(reqRows.map((r) => r.restaurant_id).filter(Boolean))
    const lonely = pendingRests.filter((r) => !covered.has(r.id))
    const lonelyUsers = new Map<string, string>()
    const claimers = lonely.map((c) => c.claimed_by).filter((x): x is string => !!x)
    if (claimers.length) {
      const { data: uu } = await db.from('users').select('id, username').in('id', claimers)
      for (const u of (uu ?? []) as any[]) lonelyUsers.set(u.id, u.username)
    }
    for (const c of lonely) {
      claimItems.push({
        requestId: null, restaurantId: c.id, restaurantName: c.name, address: null, liveVideos: 0, requesterName: null, requesterRole: null, contact: null,
        proofType: null, notes: null, ageDays: oldestDays(c.claimed_at ?? c.updated_at ?? undefined), linkedUsername: c.claimed_by ? lonelyUsers.get(c.claimed_by) ?? null : null,
        proofUrl: null, restaurantClaimStatus: 'pending',
      })
    }
    claimItems.sort((x, y) => (y.ageDays ?? 0) - (x.ageDays ?? 0))
    list.sort((a, b) => (b.ageDays ?? 0) - (a.ageDays ?? 0))
    return {
      period,
      people: { ...people, total, owners, pushIos, pushAndroid },
      posting: { ...posting, posters, full: fullPosts.length, fullUsers: fullPostUsers },
      sporking: { ...sporking, reviews, full: fullReviews.length, fullUsers: fullReviewUsers },
      viewing,
      installs,
      storyShares,
      downloads,
      health: {
        claims: waitingClaims.count,
        claimsOldestDays: oldestDays(waitingClaims.oldest ?? undefined),
        reports: reports.count ?? 0,
        reportsOldestDays: oldestDays(reports.data?.[0]?.created_at),
        list, claimItems, reportItems,
        level: waitingLevel(waitingClaims.count > 0 ? oldestDays(waitingClaims.oldest ?? undefined) : null, (reports.count ?? 0) > 0 ? oldestDays(reports.data?.[0]?.created_at) : null),
      },
    }
  } catch (e) {
    const z = { today: 0, period: 0, prev: 0 }
    return {
      period,
      people: { ...z, total: 0, owners: 0, pushIos: 0, pushAndroid: 0 }, posting: { ...z, posters: 0, full: 0, fullUsers: 0 }, sporking: { ...z, reviews: 0, full: 0, fullUsers: 0 }, viewing: z, installs: null, storyShares: null, downloads: { total: null, period: null, today: null, ios: null, android: null, through: null, androidThrough: null, iosState: 'error', androidState: 'error' },
      health: { claims: 0, claimsOldestDays: null, reports: 0, reportsOldestDays: null, level: 'fine', list: [], claimItems: [], reportItems: [] },
      error: e instanceof Error ? e.message : 'unknown',
    }
  }
}
