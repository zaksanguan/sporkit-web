import crypto from 'node:crypto'
import { supabaseAdmin } from '../supabaseAdmin'

// Google Play (Android) downloads for the admin Users tab (Dec 12, 2026).
// Reads Google's monthly install statistics CSVs from the private Play reports bucket with a read-only service account
// (sporkit-play-reports@sporkit.iam.gserviceaccount.com, invited in Play Console with "View app information and download bulk reports").
// Counts "Daily User Installs" per day into public.admin_store_downloads_daily (platform android).
// Env (Vercel, Sensitive): GOOGLE_PLAY_SA_B64 = the service account JSON key as one base64 line.
// Google posts these files 3 to 7 days late. NOT tested against the real bucket yet (file names and columns are from Google's docs).
const BUCKET = 'pubsite_prod_5391629153632814440'
const PACKAGE = 'com.sporkitapp.sporkit'
const SCOPE = 'https://www.googleapis.com/auth/devstorage.read_only'
const PREFERRED_DIMENSIONS = ['overview', 'country', 'os_version', 'device', 'language', 'carrier', 'app_version']

// Google's own short reason from an error answer (e.g. "forbidden", "accessNotConfigured"), never any secret.
async function reason(res: Response): Promise<string> {
  try {
    const j = (await res.json()) as { error?: { errors?: { reason?: string }[]; status?: string; message?: string } }
    const r = j.error?.errors?.[0]?.reason ?? j.error?.status ?? ''
    const m = (j.error?.message ?? '').replace(/[^\w .,:'-]/g, '').slice(0, 90)
    return [r, m].filter(Boolean).join(': ')
  } catch { return '' }
}

export function googleConfigured(): boolean {
  return !!process.env.GOOGLE_PLAY_SA_B64
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

async function accessToken(): Promise<string> {
  const sa = JSON.parse(Buffer.from(process.env.GOOGLE_PLAY_SA_B64 ?? '', 'base64').toString('utf8')) as { client_email: string; private_key: string; token_uri?: string }
  const aud = sa.token_uri ?? 'https://oauth2.googleapis.com/token'
  const now = Math.floor(Date.now() / 1000)
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const body = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud, iat: now, exp: now + 3600 }))
  const sig = crypto.sign('RSA-SHA256', Buffer.from(`${head}.${body}`), sa.private_key)
  const res = await fetch(aud, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, cache: 'no-store',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${body}.${b64url(sig)}` }),
  })
  if (!res.ok) throw new Error(`google token ${res.status} ${await reason(res)}`.trim())
  const j = (await res.json()) as { access_token?: string }
  if (!j.access_token) throw new Error('google token missing')
  return j.access_token
}

// Google's CSVs are UTF-16 (little endian, usually with a byte order mark). UTF-8 is accepted too.
export function decodeReport(buf: Buffer): string {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString('utf16le')
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) return Buffer.from(buf.subarray(2)).swap16().toString('utf16le')
  if (buf.length >= 4 && buf[1] === 0 && buf[3] === 0) return buf.toString('utf16le')
  return buf.toString('utf8').replace(/^﻿/, '')
}

// Splits one CSV line, keeping commas inside quotes.
function splitCsv(line: string): string[] {
  const out: string[] = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++ } else q = !q }
    else if (c === ',' && !q) { out.push(cur); cur = '' }
    else cur += c
  }
  out.push(cur)
  return out.map((x) => x.trim())
}

// "Daily User Installs" summed per Date (rows are per country / device / ... so the sum is the day's total).
export function parseInstalls(text: string): Map<string, number> {
  const out = new Map<string, number>()
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '')
  if (lines.length < 2) return out
  const head = splitCsv(lines[0])
  const iDate = head.indexOf('Date'), iN = head.indexOf('Daily User Installs')
  if (iDate < 0 || iN < 0) throw new Error('google report columns not as expected')
  for (const line of lines.slice(1)) {
    const c = splitCsv(line)
    const n = Number(c[iN])
    if (!c[iDate] || !Number.isFinite(n)) continue
    out.set(c[iDate], (out.get(c[iDate]) ?? 0) + n)
  }
  return out
}

// One file per month: the most general dimension Google offers.
export function pickMonthlyFiles(names: string[]): string[] {
  const byMonth = new Map<string, { dim: string; name: string }>()
  const re = new RegExp(`installs_${PACKAGE.replace(/\./g, '\\.')}_(\\d{6})_([a-z_]+)\\.csv$`)
  for (const name of names) {
    const m = name.match(re)
    if (!m) continue
    const rank = (d: string) => { const i = PREFERRED_DIMENSIONS.indexOf(d); return i < 0 ? 99 : i }
    const cur = byMonth.get(m[1])
    if (!cur || rank(m[2]) < rank(cur.dim)) byMonth.set(m[1], { dim: m[2], name })
  }
  return [...byMonth.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, v]) => v.name)
}

export async function syncGoogleDownloads(): Promise<{ ok: boolean; days: number; note?: string }> {
  if (!googleConfigured()) return { ok: false, days: 0, note: 'not_configured' }
  const token = await accessToken()
  const auth = { Authorization: `Bearer ${token}` }
  const getFile = (name: string) => fetch(`https://storage.googleapis.com/storage/v1/b/${BUCKET}/o/${encodeURIComponent(name)}?alt=media`, { headers: auth, cache: 'no-store' })
  const list = await fetch(`https://storage.googleapis.com/storage/v1/b/${BUCKET}/o?prefix=${encodeURIComponent(`stats/installs/installs_${PACKAGE}_`)}&maxResults=500`, { headers: auth, cache: 'no-store' })
  let files: string[] = []
  const preloaded = new Map<string, Buffer>()
  if (list.ok) {
    files = pickMonthlyFiles((((await list.json()) as { items?: { name: string }[] }).items ?? []).map((i) => i.name))
  } else {
    // Listing refused (no storage.objects.list): try the expected file names for the last three months instead.
    const listProblem = `google list ${list.status} ${await reason(list)}`.trim()
    const d = new Date()
    const months = [0, 1, 2].map((k) => { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1)); return `${m.getUTCFullYear()}${String(m.getUTCMonth() + 1).padStart(2, '0')}` })
    let lastProblem = ''
    for (const mo of months) {
      for (const dim of PREFERRED_DIMENSIONS.slice(0, 4)) {
        const name = `stats/installs/installs_${PACKAGE}_${mo}_${dim}.csv`
        const res = await getFile(name)
        if (res.ok) { preloaded.set(name, Buffer.from(await res.arrayBuffer())); files.push(name); break }
        if (res.status !== 404) lastProblem = `google file ${res.status} ${await reason(res)}`.trim()
      }
    }
    if (files.length === 0) throw new Error(lastProblem ? `${listProblem}; ${lastProblem}` : `${listProblem}; no files found by name`)
  }
  if (files.length === 0) return { ok: true, days: 0, note: 'no_files_yet' }
  const perDay = new Map<string, number>()
  for (const name of files) {
    let buf = preloaded.get(name)
    if (!buf) {
      const res = await getFile(name)
      if (!res.ok) throw new Error(`google file ${res.status} ${await reason(res)}`.trim())
      buf = Buffer.from(await res.arrayBuffer())
    }
    for (const [d, n] of parseInstalls(decodeReport(buf))) perDay.set(d, n)
  }
  if (perDay.size === 0) return { ok: true, days: 0, note: 'no_data_yet' }
  const rows = [...perDay].map(([day, downloads]) => ({ day, platform: 'android', downloads, updated_at: new Date().toISOString() }))
  const { error } = await supabaseAdmin().from('admin_store_downloads_daily').upsert(rows, { onConflict: 'day,platform' })
  if (error) throw new Error(`store: ${error.message}`)
  return { ok: true, days: rows.length }
}
