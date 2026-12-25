'use server'

import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { supabaseAdmin } from '../../lib/supabaseAdmin'
import { verifyTotp } from '../../lib/admin/totp'
import { fetchPlaceDetails, findCandidates, hasKey } from '../../lib/admin/googlePlaces'
import { placeholderProblem } from '../../lib/admin/translations'
import { ADMIN_COOKIE, createSessionToken, readAdminEnv, requireAdmin, safeEqual } from '../../lib/admin/session'

const MAX_FAILS = 8            // wrong tries in the window below, counted for the whole page (one admin)
const WINDOW_MIN = 15
export type LoginState = { error?: string }

const text = (v: FormDataEntryValue | null, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const env = readAdminEnv()
  if (!env) return { error: 'Admin login is not set up yet.' }

  const username = text(formData.get('username'), 100).trim()
  const password = text(formData.get('password'), 200)
  const code = text(formData.get('code'), 20).replace(/\s+/g, '')

  const db = supabaseAdmin()
  const since = new Date(Date.now() - WINDOW_MIN * 60 * 1000).toISOString()
  const { count, error } = await db
    .from('admin_login_attempts')
    .select('id', { count: 'exact', head: true })
    .eq('ok', false)
    .gte('created_at', since)
  // If we cannot count the tries we do not let anyone in.
  if (error) return { error: 'Login is not available right now. Try again in a minute.' }
  if ((count ?? 0) >= MAX_FAILS) return { error: `Too many wrong tries. Try again in ${WINDOW_MIN} minutes.` }

  // Check all three every time so the answer never shows which one was wrong.
  const userOk = safeEqual(username, env.username)
  const passOk = safeEqual(password, env.password)
  let step: number | null = null
  try {
    step = verifyTotp(code, env.totp)
  } catch {
    return { error: 'Admin login is not set up correctly.' }
  }
  let replay = false
  if (step !== null) {
    const { count: used } = await db
      .from('admin_login_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('ok', true)
      .eq('totp_step', step)
    replay = (used ?? 0) > 0 // a code works once
  }
  const ok = userOk && passOk && step !== null && !replay

  await db.from('admin_login_attempts').insert({ ok, totp_step: ok ? step : null })
  // Keep the table small.
  await db.from('admin_login_attempts').delete().lt('created_at', new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString())

  if (!ok) return { error: 'Wrong details. Check the username, password and code.' }

  const { token, expires } = createSessionToken(env)
  ;(await cookies()).set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/admin',
    expires,
  })
  redirect('/admin')
}

export async function logout(): Promise<void> {
  ;(await cookies()).delete({ name: ADMIN_COOKIE, path: '/admin' })
  redirect('/admin/login')
}

// Refresh button: ask the checker to run once now. The page then re-reads the saved numbers.
// Needs ADMIN_CHECK_SECRET in Vercel (same value as the Supabase function secret). Without it the button only re-reads.
const CHECK_PATH = '/functions/v1/dynamic-worker' // the checker's live address (display name admin-check)
export async function refreshNow(): Promise<{ ran: boolean }> {
  await requireAdmin()
  const secret = process.env.ADMIN_CHECK_SECRET
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!secret || !base) return { ran: false }
  try {
    const res = await fetch(`${base}${CHECK_PATH}?mode=check`, {
      method: 'POST',
      headers: { 'x-webhook-secret': secret },
      cache: 'no-store',
      signal: AbortSignal.timeout(20000),
    })
    return { ran: res.ok }
  } catch {
    return { ran: false }
  }
}

// Hide / Unhide a broken YouTube video (admin step 7). Only changes the video's status; sporks, Bites and notifications stay.
// Server-side function supabase/sql/youtube_health.sql (service role only). Results: hidden | unhidden | not_found | not_active |
// already_hidden | not_hidden_by_admin | error.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export async function setYoutubeHidden(videoId: string, hide: boolean): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  const { data, error } = await supabaseAdmin().rpc('admin_set_youtube_hidden', { p_video_id: videoId, p_hide: !!hide })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// Restaurants page (issue #15): act on a row of the weekly Google check. Server-side function supabase/sql/place_admin.sql
// (service role only). Actions: close | temp_close | reopen | dismiss. Results: closed | temp_closed | reopened | dismissed |
// not_found | wrong_state | error. Closing hides the restaurant's videos in the app; sporks, History and Bites stay.
const PLACE_ACTIONS = new Set(['close', 'temp_close', 'reopen', 'dismiss'])
export async function setRestaurantState(restaurantId: string, action: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof restaurantId !== 'string' || !UUID.test(restaurantId)) return { result: 'not_found' }
  if (typeof action !== 'string' || !PLACE_ACTIONS.has(action)) return { result: 'error' }
  const { data, error } = await supabaseAdmin().rpc('admin_set_restaurant_state', { p_restaurant_id: restaurantId, p_action: action })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// Tag a restaurant from the Pending videos page (issue #16). Server-side function supabase/sql/admin_restaurant_tags.sql: only approved
// cuisine tags, only for a restaurant that has none yet. Results: tagged | invalid | not_found | already_tagged | error.
export async function setRestaurantTags(restaurantId: string, tags: string[]): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof restaurantId !== 'string' || !UUID.test(restaurantId)) return { result: 'not_found' }
  if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) return { result: 'invalid' }
  const { data, error } = await supabaseAdmin().rpc('admin_set_restaurant_tags', { p_restaurant_id: restaurantId, p_tags: tags })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// Approve / Hide a seeded YouTube video that is waiting for review (admin step 8, issue #14).
// Server-side function supabase/sql/admin_pending_videos.sql (service role only). It only touches videos that are
// still "pending" and came from YouTube. Results: approved | hidden | not_found | not_pending | no_restaurant |
// restaurant_closed | no_tags | error.
export async function reviewPending(videoId: string, approve: boolean): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  const { data, error } = await supabaseAdmin().rpc('admin_review_pending', { p_video_id: videoId, p_approve: !!approve })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// Approve / Reject a restaurant claim on the Users tab (Claims to review). Server-side function supabase/sql/admin_claims.sql
// (service role only). Approve needs the owner's SporkIt username unless the request already knows the account.
// Results: approved | rejected | not_found | not_pending | no_restaurant | already_claimed | need_account | user_not_found |
// not_owner_account | user_not_active | owns_other | other_pending | error.
export async function decideClaim(requestId: string, approve: boolean, username?: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof requestId !== 'string' || !UUID.test(requestId)) return { result: 'not_found' }
  const name = typeof username === 'string' ? username.trim().slice(0, 60) : ''
  if (name && !/^@?[A-Za-z0-9._]+$/.test(name)) return { result: 'user_not_found' }
  const { data, error } = await supabaseAdmin().rpc('admin_decide_claim', { p_request: requestId, p_approve: !!approve, p_username: name || null })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// The Dish field on the Pending videos page. Server-side functions supabase/sql/admin_pending_dish.sql (service role only).
// Set results: set | added | cleared | not_found | not_pending | invalid | bad_cuisine | error. A dish that is not on the curated list
// needs a cuisine and is added to the list (so the app's dish picker and flavor data know it).
export type DishOption = { name: string; cuisine: string | null }
export async function listDishes(): Promise<DishOption[]> {
  await requireAdmin()
  const { data, error } = await supabaseAdmin().rpc('admin_dish_list')
  if (error || !Array.isArray(data)) return []
  return data as DishOption[]
}
export async function setPendingDish(videoId: string, dish: string, cuisine?: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  const d = typeof dish === 'string' ? dish.slice(0, 80) : ''
  const c = typeof cuisine === 'string' && cuisine ? cuisine : null
  const { data, error } = await supabaseAdmin().rpc('admin_set_pending_dish', { p_video_id: videoId, p_dish: d, p_cuisine: c })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// The "No dish" list in the Review tab: live YouTube videos that have no dish yet, and setting one. Server-side functions
// supabase/sql/admin_nodish.sql (service role only). A dish is only ever ADDED to a video that has none (never changed or cleared).
// Set results: set | added | not_found | not_dishless | invalid | bad_cuisine | error.
export type NoDishItem = {
  video_id: string
  youtube_video_id: string
  title: string | null
  restaurant_name: string | null
  tags: string[]
  is_vertical: boolean | null
  total: number
}
export async function loadNoDish(limit: number): Promise<{ rows: NoDishItem[]; total: number; problem: string }> {
  await requireAdmin()
  const n = typeof limit === 'number' && limit >= 1 ? Math.min(Math.floor(limit), 200) : 25
  const { data, error } = await supabaseAdmin().rpc('admin_nodish_list', { p_limit: n })
  if (error || !Array.isArray(data)) return { rows: [], total: 0, problem: 'The list could not be read. Has supabase/sql/admin_nodish.sql been run?' }
  const rows = data as NoDishItem[]
  return { rows, total: rows.length > 0 ? Number(rows[0].total) : 0, problem: '' }
}
// The "In-app posts" list in the Review tab (issue #111, step 1: view only). Server-side function
// supabase/sql/admin_inapp_posts.sql (service role only). It reads posts made inside SporkIt, newest first, never removed ones.
export type InAppPost = {
  video_id: string
  status: string
  created_at: string
  thumbnail_url: string | null
  poster_username: string | null
  dish_name: string | null
  restaurant_name: string | null
  caption: string | null
  cuisine_tags: string[]
  protein_tags: string[]
  diet_tags: string[]
  meal_tags: string[]
  total: number
}
export async function loadInAppPosts(limit: number): Promise<{ rows: InAppPost[]; total: number; problem: string }> {
  await requireAdmin()
  const n = typeof limit === 'number' && limit >= 1 ? Math.min(Math.floor(limit), 200) : 25
  const { data, error } = await supabaseAdmin().rpc('admin_inapp_posts_list', { p_limit: n, p_offset: 0 })
  if (error || !Array.isArray(data)) return { rows: [], total: 0, problem: 'The list could not be read. Has supabase/sql/admin_inapp_posts.sql been run?' }
  const rows = data as InAppPost[]
  return { rows, total: rows.length > 0 ? Number(rows[0].total) : 0, problem: '' }
}
// Edit one in-app post (issue #111, step 2). Server-side function supabase/sql/admin_edit_inapp_post.sql (service role only);
// every real change is written to admin_post_edits (old and new value). Only these keys are passed on, nothing else.
// Results: ok | no_change | not_found | not_allowed | invalid | too_long | invalid_tags | bad_cuisine | error.
export type InAppPatch = {
  dish?: string
  dish_cuisine?: string
  caption?: string
  cuisine_tags?: string[]
  protein_tags?: string[]
  diet_tags?: string[]
  meal_tags?: string[]
}
export async function editInAppPost(videoId: string, patch: InAppPatch): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  if (!patch || typeof patch !== 'object') return { result: 'invalid' }
  const clean: Record<string, unknown> = {}
  if (typeof patch.dish === 'string') clean.dish = patch.dish.slice(0, 80)
  if (typeof patch.dish_cuisine === 'string') clean.dish_cuisine = patch.dish_cuisine.slice(0, 40)
  if (typeof patch.caption === 'string') clean.caption = patch.caption.slice(0, 600)
  for (const k of ['cuisine_tags', 'protein_tags', 'diet_tags', 'meal_tags'] as const) {
    const v = patch[k]
    if (Array.isArray(v)) clean[k] = v.filter((t) => typeof t === 'string').slice(0, 12).map((t) => t.slice(0, 40))
  }
  if (Object.keys(clean).length === 0) return { result: 'no_change' }
  const { data, error } = await supabaseAdmin().rpc('admin_edit_inapp_post', { p_video_id: videoId, p_patch: clean })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}
export async function setLiveDish(videoId: string, dish: string, cuisine?: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  const d = typeof dish === 'string' ? dish.slice(0, 80) : ''
  const c = typeof cuisine === 'string' && cuisine ? cuisine : null
  const { data, error } = await supabaseAdmin().rpc('admin_set_live_dish', { p_video_id: videoId, p_dish: d, p_cuisine: c })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// "Wrong place?" on the Pending videos page (part 1): look for a restaurant we already have, then move a pending video to it.
// Server-side functions supabase/sql/admin_pending_move.sql (service role only). Move results: moved | not_found | not_pending |
// restaurant_not_found | restaurant_closed | same_restaurant | error. Only the video's restaurant changes; it stays pending.
export type RestaurantHit = { restaurant_id: string; name: string; status: string; tags: string[]; address: string | null; live_videos: number }
export async function searchRestaurants(term: string): Promise<{ result: string; hits: RestaurantHit[] }> {
  await requireAdmin()
  const t = typeof term === 'string' ? term.trim().slice(0, 80) : ''
  if (t.length < 2) return { result: 'short', hits: [] }
  const { data, error } = await supabaseAdmin().rpc('admin_search_restaurants', { p_term: t, p_limit: 8 })
  if (error || !Array.isArray(data)) return { result: 'error', hits: [] }
  return { result: 'ok', hits: data as RestaurantHit[] }
}
export async function movePendingVideo(videoId: string, restaurantId: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  if (typeof restaurantId !== 'string' || !UUID.test(restaurantId)) return { result: 'restaurant_not_found' }
  const { data, error } = await supabaseAdmin().rpc('admin_move_pending_video', { p_video_id: videoId, p_restaurant_id: restaurantId })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}

// "Wrong place?" part 2: a restaurant that is not in the app yet. Zak types a name or pastes a Google Maps link, picks the right Google
// result, picks tags from the approved list, and ONE database function (supabase/sql/admin_pending_add_place.sql) creates the
// restaurant + location and moves the video. A place that is already in the app is only moved onto, never created twice.
// Search results: ok | short | no_key | none | no_name | error.  Add results: created_and_moved | moved_existing | invalid | not_found |
// not_pending | restaurant_closed | no_key | place_not_found | error.
export type PlaceHit = { placeId: string; name: string; address: string; existing: { restaurantId: string; name: string; status: string } | null }
export async function findGooglePlaces(query: string): Promise<{ result: string; hits: PlaceHit[] }> {
  await requireAdmin()
  const q = typeof query === 'string' ? query.trim().slice(0, 400) : ''
  if (q.length < 2) return { result: 'short', hits: [] }
  if (!hasKey()) return { result: 'no_key', hits: [] }
  try {
    const found = await findCandidates(q)
    if (found.result !== 'ok') return { result: found.result, hits: [] }
    const ids = found.hits.map((h) => h.placeId)
    const { data } = await supabaseAdmin()
      .from('restaurant_locations')
      .select('google_places_id, restaurants(id, name, status)')
      .in('google_places_id', ids)
    const have = new Map<string, { restaurantId: string; name: string; status: string }>()
    for (const row of (data ?? []) as unknown as { google_places_id: string; restaurants: { id: string; name: string; status: string } | { id: string; name: string; status: string }[] | null }[]) {
      const r = Array.isArray(row.restaurants) ? row.restaurants[0] : row.restaurants
      if (r && !have.has(row.google_places_id)) have.set(row.google_places_id, { restaurantId: r.id, name: r.name, status: r.status })
    }
    return { result: 'ok', hits: found.hits.map((h) => ({ ...h, existing: have.get(h.placeId) ?? null })) }
  } catch {
    return { result: 'error', hits: [] }
  }
}
export async function addPlaceAndMove(videoId: string, placeId: string, tags: string[], nameOverride?: string): Promise<{ result: string; name?: string }> {
  await requireAdmin()
  if (typeof videoId !== 'string' || !UUID.test(videoId)) return { result: 'not_found' }
  if (typeof placeId !== 'string' || !placeId) return { result: 'place_not_found' }
  if (!Array.isArray(tags) || tags.some((t) => typeof t !== 'string')) return { result: 'invalid' }
  if (!hasKey()) return { result: 'no_key' }
  try {
    const p = await fetchPlaceDetails(placeId)
    if (!p) return { result: 'place_not_found' }
    // Zak may type his own name (for example "Gaggan Anand" when Google only lists the venue). Address, pin and hours stay Google's.
    // Only used when a NEW restaurant is created; a place already in the app keeps its own name.
    const typed = typeof nameOverride === 'string' ? nameOverride.replace(/\s+/g, ' ').trim().slice(0, 120) : ''
    const name = typed || p.name
    const { data, error } = await supabaseAdmin().rpc('admin_add_place_and_move', {
      p_video_id: videoId,
      p_place_id: p.placeId,
      p_name: name,
      p_address: p.address,
      p_lat: p.latitude,
      p_lng: p.longitude,
      p_district: p.district || null,
      p_city: p.city || null,
      p_hours: p.hours,
      p_price_tier: p.priceTier,
      p_website: p.websiteUri,
      p_tags: tags,
    })
    const out = data as { result?: string; restaurant_name?: string } | null
    if (error || !out || typeof out.result !== 'string') return { result: 'error' }
    return { result: out.result, name: out.restaurant_name }
  } catch {
    return { result: 'error' }
  }
}

// Leftover files page (issue #17, step 2): delete files nobody owns. The page is never trusted: the list is read AGAIN here
// (supabase/sql/leftover_files.sql: only files older than 24 hours that nothing in the database points to) and only names that are
// still on it are removed. In a group that looks wrong (30% or more of 10+ files), deleting several at once needs the group name typed.
// Results: deleted | nothing | confirm_needed | error. Removing a file cannot be undone.
const LEFTOVER_BUCKETS = new Set(['claim-proofs', 'avatars', 'post-photos'])
export async function deleteLeftoverFiles(bucket: string, names: string[], typed?: string): Promise<{ result: string; deleted: number; skipped: number }> {
  await requireAdmin()
  const fail = (result: string) => ({ result, deleted: 0, skipped: 0 })
  if (typeof bucket !== 'string' || !LEFTOVER_BUCKETS.has(bucket)) return fail('error')
  if (!Array.isArray(names) || names.length === 0 || names.length > 200 || names.some((n) => typeof n !== 'string' || !n || n.length > 400)) return fail('error')
  const db = supabaseAdmin()
  const [list, totals] = await Promise.all([db.rpc('admin_leftover_files'), db.rpc('admin_leftover_totals')])
  if (list.error || totals.error) return fail('error')
  const stillLeft = new Set((list.data ?? []).filter((r: { bucket: string }) => r.bucket === bucket).map((r: { name: string }) => r.name))
  const wanted = Array.from(new Set(names))
  const allowed = wanted.filter((n) => stillLeft.has(n))
  if (allowed.length === 0) return { result: 'nothing', deleted: 0, skipped: wanted.length }
  const t = (totals.data ?? []).find((r: { bucket: string }) => r.bucket === bucket)
  const looksWrong = !t || (Number(t.total_files) >= 10 && Number(t.leftover_files) / Number(t.total_files) > 0.3)
  if (looksWrong && allowed.length > 1 && typed !== bucket) return fail('confirm_needed')
  let deleted = 0
  for (let i = 0; i < allowed.length; i += 50) {
    const chunk = allowed.slice(i, i + 50)
    const { data, error } = await db.storage.from(bucket).remove(chunk)
    if (error) return { result: 'error', deleted, skipped: wanted.length - deleted }
    deleted += (data ?? []).length
  }
  return { result: deleted > 0 ? 'deleted' : 'nothing', deleted, skipped: wanted.length - deleted }
}

// Leftover Bunny videos (issue #41). The Bunny key lives only in Supabase, so both calls go to the checker function
// (same secret and address as refreshNow). The list is read when the Leftover files page opens; Delete re-checks everything on the server:
// only videos that are still unused and older than 24 hours are removed, and nothing at all when the list looks wrong. A deleted video cannot be brought back.
export type BunnyLeftover = { guid: string; title: string; size: number; uploaded: string }
export async function listBunnyLeftovers(): Promise<{ ok: boolean; total: number; looksWrong: boolean; items: BunnyLeftover[] }> {
  await requireAdmin()
  const secret = process.env.ADMIN_CHECK_SECRET
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  const none = { ok: false, total: 0, looksWrong: false, items: [] as BunnyLeftover[] }
  if (!secret || !base) return none
  try {
    const res = await fetch(`${base}${CHECK_PATH}?mode=bunny-list`, { method: 'POST', headers: { 'x-webhook-secret': secret }, cache: 'no-store', signal: AbortSignal.timeout(25000) })
    const out = await res.json().catch(() => null)
    if (!res.ok || !out || !out.ok || !Array.isArray(out.leftovers)) return none
    return { ok: true, total: Number(out.total) || 0, looksWrong: !!out.looksWrong, items: out.leftovers as BunnyLeftover[] }
  } catch {
    return none
  }
}

export async function deleteBunnyLeftovers(guids: string[]): Promise<{ result: string; deleted: number; skipped: number }> {
  await requireAdmin()
  const fail = (result: string) => ({ result, deleted: 0, skipped: 0 })
  const secret = process.env.ADMIN_CHECK_SECRET
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!secret || !base) return fail('error')
  if (!Array.isArray(guids) || guids.length === 0 || guids.length > 50 || guids.some((g) => typeof g !== 'string' || !/^[0-9a-f-]{36}$/i.test(g))) return fail('error')
  try {
    const res = await fetch(`${base}${CHECK_PATH}?mode=bunny-delete`, {
      method: 'POST',
      headers: { 'x-webhook-secret': secret, 'Content-Type': 'application/json' },
      body: JSON.stringify({ guids }),
      cache: 'no-store',
      signal: AbortSignal.timeout(50000),
    })
    const out = await res.json().catch(() => null)
    if (!out || typeof out.result !== 'string') return fail('error')
    return { result: out.result, deleted: Number(out.deleted) || 0, skipped: Number(out.skipped) || 0 }
  } catch {
    return fail('error')
  }
}

// Translations page (Thai, dormant until the Thai release). Table supabase/sql/translations.sql in the app repo (service role writes only).
// Editing a line keeps its approval as it is: an approved line goes live in the app right away, so the page warns about that.
// Results: saved | approved | unapproved | not_found | too_long | empty | bad_placeholders | error.
export async function saveTranslation(key: string, text: string): Promise<{ result: string; message?: string }> {
  await requireAdmin()
  if (typeof key !== 'string' || !key || key.length > 200 || typeof text !== 'string') return { result: 'error' }
  const t = text.replace(/\r\n/g, '\n').trim()
  if (!t) return { result: 'empty' }
  if (t.length > 2000) return { result: 'too_long' }
  const db = supabaseAdmin()
  const { data: row, error: e1 } = await db.from('translations').select('english').eq('lang', 'th').eq('key', key).maybeSingle()
  if (e1) return { result: 'error' }
  if (!row) return { result: 'not_found' }
  const problem = placeholderProblem(row.english, t)
  if (problem) return { result: 'bad_placeholders', message: problem }
  const { error } = await db.from('translations').update({ text: t }).eq('lang', 'th').eq('key', key)
  return { result: error ? 'error' : 'saved' }
}
export async function setTranslationApproved(key: string, approved: boolean): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof key !== 'string' || !key || key.length > 200) return { result: 'error' }
  const { data, error } = await supabaseAdmin().from('translations').update({ approved: !!approved }).eq('lang', 'th').eq('key', key).select('key')
  if (error) return { result: 'error' }
  if (!data || data.length === 0) return { result: 'not_found' }
  return { result: approved ? 'approved' : 'unapproved' }
}

// Approve many lines in one go (the "Approve all shown" button). The server
// re-checks every line's placeholders and skips any that would break the app.
export async function approveTranslations(keys: string[]): Promise<{ result: string; approved?: number; skipped?: number }> {
  await requireAdmin()
  if (!Array.isArray(keys) || keys.length === 0 || keys.length > 1500) return { result: 'error' }
  const clean = keys.filter((k) => typeof k === 'string' && k.length > 0 && k.length <= 200)
  const db = supabaseAdmin()
  const { data, error } = await db.from('translations').select('key, text, english, approved').eq('lang', 'th').in('key', clean)
  if (error || !data) return { result: 'error' }
  const ok: string[] = []
  let skipped = 0
  for (const r of data) {
    if (r.approved) continue
    if (!r.text || !r.text.trim() || placeholderProblem(r.english, r.text)) { skipped++; continue }
    ok.push(r.key)
  }
  if (ok.length > 0) {
    const { error: e2 } = await db.from('translations').update({ approved: true }).eq('lang', 'th').in('key', ok)
    if (e2) return { result: 'error' }
  }
  return { result: 'done', approved: ok.length, skipped }
}

// Thai lines for the Review tab. Loaded when the Thai section opens (not with the dashboard, so the dashboard stays light).
export async function loadTranslations(): Promise<{ rows: { key: string; text: string; english: string | null; approved: boolean; updated_at: string }[]; problem: string }> {
  await requireAdmin()
  const db = supabaseAdmin()
  const rows: { key: string; text: string; english: string | null; approved: boolean; updated_at: string }[] = []
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await db.from('translations').select('key,text,english,approved,updated_at').eq('lang', 'th').order('key').range(from, from + 999)
    if (error) return { rows: [], problem: 'The translations table cannot be read yet. It is created when the Thai release is prepared.' }
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  return { rows, problem: '' }
}

// Decide a user report on the Reports page. Writes straight to `reports` with the service role (no SQL file needed).
// handled -> 'actioned', dismiss -> 'dismissed'. Only a PENDING report can be decided. Results: handled | dismissed | not_found | not_pending | error.
export async function decideReport(reportId: string, outcome: 'handled' | 'dismiss'): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof reportId !== 'string' || !UUID.test(reportId)) return { result: 'not_found' }
  const status = outcome === 'handled' ? 'actioned' : outcome === 'dismiss' ? 'dismissed' : null
  if (!status) return { result: 'error' }
  const db = supabaseAdmin()
  const { data: row, error: readErr } = await db.from('reports').select('id, status').eq('id', reportId).maybeSingle()
  if (readErr) return { result: 'error' }
  if (!row) return { result: 'not_found' }
  if (row.status !== 'pending') return { result: 'not_pending' }
  const { data, error } = await db.from('reports').update({ status, updated_at: new Date().toISOString() }).eq('id', reportId).eq('status', 'pending').select('id')
  if (error) return { result: 'error' }
  if (!data || data.length === 0) return { result: 'not_pending' }
  return { result: outcome === 'handled' ? 'handled' : 'dismissed' }
}

// Hide the video behind a pending VIDEO report and close the report, in one step (Reports page, "Hide video").
// Server-side function supabase/sql/admin_hide_reported_video.sql (service role only). Sporks and Bites stay.
// Results: hidden | hidden_and_notified | already_hidden | not_found | not_pending | not_a_video | video_not_found | error.
export async function hideReportedVideo(reportId: string): Promise<{ result: string }> {
  await requireAdmin()
  if (typeof reportId !== 'string' || !UUID.test(reportId)) return { result: 'not_found' }
  const { data, error } = await supabaseAdmin().rpc('admin_hide_reported_video', { p_report_id: reportId })
  if (error || typeof data !== 'string') return { result: 'error' }
  return { result: data }
}
