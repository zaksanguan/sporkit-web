import crypto from 'node:crypto'
import zlib from 'node:zlib'
import { supabaseAdmin } from '../supabaseAdmin'
import { googleConfigured, syncGoogleDownloads } from './googlePlayDownloads'

// Apple App Store downloads for the admin Users tab (Dec 12, 2026).
// Reads Apple's Analytics Reports API ("App Downloads Standard", daily instances), counts only "First-time download" rows (Apple's spelling, compared without case),
// and keeps one number per day in public.admin_store_downloads_daily (SQL: sporkit-app supabase/sql/admin_store_downloads_daily.sql).
// Env (Vercel, Sensitive): APPSTORE_KEY_ID, APPSTORE_ISSUER_ID, APPSTORE_PRIVATE_KEY_B64 (the .p8 file as one base64 line).
// A key with the Sales role is enough; the one ongoing report request was created once with a temporary Admin key.
// Dec 18: first real Apple data read; the type was spelled "First-time download" and was missed by an exact capital-D match (fixed). Per-day sums from the Dec 13-17 instances: Dec 11 = 4, Dec 13 = 3, Dec 16 = 1; compare with App Store Connect.
const APP_ID = '6813442650'
const REPORT_NAME = 'App Downloads Standard'
const API = 'https://api.appstoreconnect.apple.com'
const STALE_MS = 6 * 3600 * 1000
const BUDGET_MS = 9000

export function appleConfigured(): boolean {
  return !!(process.env.APPSTORE_KEY_ID && process.env.APPSTORE_ISSUER_ID && process.env.APPSTORE_PRIVATE_KEY_B64)
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')
function token(): string {
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'ES256', kid: process.env.APPSTORE_KEY_ID, typ: 'JWT' }))
  const body = b64url(JSON.stringify({ iss: process.env.APPSTORE_ISSUER_ID, iat: now, exp: now + 15 * 60, aud: 'appstoreconnect-v1' }))
  const key = Buffer.from(process.env.APPSTORE_PRIVATE_KEY_B64 ?? '', 'base64').toString('utf8')
  const sig = crypto.sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' })
  return `${head}.${body}.${b64url(sig)}`
}
async function api(path: string): Promise<any> {
  const res = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token()}` }, cache: 'no-store' })
  if (!res.ok) throw new Error(`apple ${res.status} ${path.split('?')[0]}`)
  return res.json()
}

// "First-time Download" rows summed per Date. The file is gzip text, tab or comma separated (detected from the header line).
export function parseDownloads(text: string): Map<string, number> {
  const out = new Map<string, number>()
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '')
  if (lines.length < 2) return out
  const sep = lines[0].includes('\t') ? '\t' : ','
  const head = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ''))
  const iDate = head.indexOf('Date'), iType = head.indexOf('Download Type'), iCount = head.indexOf('Counts')
  if (iDate < 0 || iType < 0 || iCount < 0) throw new Error('apple report columns not as expected')
  for (const line of lines.slice(1)) {
    const c = line.split(sep).map((x) => x.trim().replace(/^"|"$/g, ''))
    if (c[iType]?.toLowerCase() !== 'first-time download') continue // Apple writes "First-time download" (lowercase d, seen Dec 18); compare without case
    const n = Number(c[iCount])
    if (!Number.isFinite(n)) continue
    out.set(c[iDate], (out.get(c[iDate]) ?? 0) + n)
  }
  return out
}

// Pull the daily instances Apple has and store one number per day. Instances can repeat a day or arrive late, so per day we keep the
// LARGEST number seen across instances (a repeat gives the same number; if late batches turn out to be additive this understates: compare with App Store Connect).
export async function syncAppleDownloads(): Promise<{ ok: boolean; days: number; note?: string }> {
  if (!appleConfigured()) return { ok: false, days: 0, note: 'not_configured' }
  const t0 = Date.now()
  const reqs = await api(`/v1/apps/${APP_ID}/analyticsReportRequests?filter[accessType]=ONGOING`)
  const reqId = reqs.data?.[0]?.id
  if (!reqId) return { ok: false, days: 0, note: 'no_ongoing_request' }
  const reps = await api(`/v1/analyticsReportRequests/${reqId}/reports?filter[name]=${encodeURIComponent(REPORT_NAME)}&limit=50`)
  const repId = reps.data?.[0]?.id
  if (!repId) return { ok: false, days: 0, note: 'no_report_yet' }
  const inst = await api(`/v1/analyticsReports/${repId}/instances?filter[granularity]=DAILY&limit=200`)
  const best = new Map<string, number>()
  for (const i of inst.data ?? []) {
    if (Date.now() - t0 > BUDGET_MS) break
    const segs = await api(`/v1/analyticsReportInstances/${i.id}/segments`)
    const perInstance = new Map<string, number>()
    for (const s of segs.data ?? []) {
      const url = s.attributes?.url
      if (!url) continue
      const res = await fetch(url, { cache: 'no-store' })
      if (!res.ok) continue
      const buf = Buffer.from(await res.arrayBuffer())
      let text: string
      try { text = zlib.gunzipSync(buf).toString('utf8') } catch { text = buf.toString('utf8') }
      for (const [d, n] of parseDownloads(text)) perInstance.set(d, (perInstance.get(d) ?? 0) + n)
    }
    for (const [d, n] of perInstance) best.set(d, Math.max(best.get(d) ?? 0, n))
  }
  if (best.size === 0) return { ok: true, days: 0, note: 'no_data_yet' }
  const db = supabaseAdmin()
  const rows = [...best].map(([day, downloads]) => ({ day, platform: 'ios', downloads, updated_at: new Date().toISOString() }))
  const { error } = await db.from('admin_store_downloads_daily').upsert(rows, { onConflict: 'day,platform' })
  if (error) throw new Error(`store: ${error.message}`)
  return { ok: true, days: rows.length }
}

export type StoreState = 'ok' | 'waiting' | 'not_set_up' | 'error'
export type StoreDownloads = {
  total: number | null; period: number | null; today: number | null; ios: number | null; android: number | null
  through: string | null; androidThrough: string | null
  iosState: StoreState; androidState: StoreState; iosDetail?: string; androidDetail?: string
}

// Read what is stored; sync first when the stored data is older than STALE_MS (one admin page load every few hours pays for it).
// Apple and Google are synced separately: one failing never hides the other.
export async function loadStoreDownloads(fromDay: string, todayDay: string): Promise<StoreDownloads> {
  const empty: StoreDownloads = { total: null, period: null, today: null, ios: null, android: null, through: null, androidThrough: null, iosState: 'not_set_up', androidState: 'not_set_up' }
  const iosOn = appleConfigured(), androidOn = googleConfigured()
  if (!iosOn && !androidOn) return empty
  try {
    const db = supabaseAdmin()
    const read = () => db.from('admin_store_downloads_daily').select('day, platform, downloads, updated_at').order('day', { ascending: true }).limit(4000)
    let { data, error } = await read()
    if (error) return { ...empty, iosState: iosOn ? 'error' : 'not_set_up', androidState: androidOn ? 'error' : 'not_set_up' }
    const newest = (pf: string) => (data ?? []).filter((r: any) => r.platform === pf).reduce((m: string, r: any) => (r.updated_at > m ? r.updated_at : m), '')
    const stale = (pf: string) => { const n = newest(pf); return !n || Date.now() - Date.parse(n) > STALE_MS }
    const detail: Record<string, string> = {}
    const problem: Record<string, string> = {}
    if (iosOn && stale('ios')) {
      try { detail.ios = (await syncAppleDownloads()).note ?? '' } catch (e) { problem.ios = e instanceof Error ? e.message : 'unknown' }
    }
    if (androidOn && stale('android')) {
      try { detail.android = (await syncGoogleDownloads()).note ?? '' } catch (e) { problem.android = e instanceof Error ? e.message : 'unknown' }
    }
    if (detail.ios !== undefined || detail.android !== undefined || problem.ios || problem.android) ({ data, error } = await read())
    const rows = (data ?? []) as { day: string; platform: string; downloads: number }[]
    const of = (pf: string) => rows.filter((r) => r.platform === pf)
    const sum = (f: (r: { day: string }) => boolean, pf?: string) => rows.filter((r) => (pf ? r.platform === pf : true) && f(r)).reduce((a, r) => a + r.downloads, 0)
    const stateOf = (on: boolean, pf: string): StoreState => (!on ? 'not_set_up' : problem[pf] ? (of(pf).length ? 'ok' : 'error') : of(pf).length ? 'ok' : 'waiting')
    const iosRows = of('ios'), andRows = of('android')
    const any = iosRows.length + andRows.length > 0
    return {
      total: any ? sum(() => true) : null,
      period: any ? sum((r) => r.day >= fromDay) : null, today: any ? sum((r) => r.day >= todayDay) : null,
      ios: iosRows.length ? sum(() => true, 'ios') : null, android: andRows.length ? sum(() => true, 'android') : null,
      through: iosRows.length ? iosRows[iosRows.length - 1].day : null, androidThrough: andRows.length ? andRows[andRows.length - 1].day : null,
      iosState: stateOf(iosOn, 'ios'), androidState: stateOf(androidOn, 'android'),
      iosDetail: problem.ios ?? detail.ios, androidDetail: problem.android ?? detail.android,
    }
  } catch {
    return { ...empty, iosState: iosOn ? 'error' : 'not_set_up', androidState: androidOn ? 'error' : 'not_set_up' }
  }
}
