// Google Places (New) for the admin "Wrong place?" panel. Server only (the key must never reach the browser).
// Same lookups as sporkit-app scripts/add-restaurant.js: a text search, then the full details of the ONE place Zak picks.
// The key is GOOGLE_PLACES_API_KEY on Vercel = the SporkIt Seed project key (daily quota caps set there, so a mistake cannot run up a bill).

const BANGKOK = { latitude: 13.7563, longitude: 100.5018 }
const PLACE_ID = /^[A-Za-z0-9_-]{10,200}$/

// Only Google hosts are ever fetched or followed, so a pasted link cannot make the server call anywhere else.
const MAPS_HOST = /^(?:maps\.app\.goo\.gl|goo\.gl|(?:www\.|maps\.)?google\.[a-z.]+)$/i

export type PlaceHint = { name: string | null; lat: number | null; lng: number | null }
export type PlaceCandidate = { placeId: string; name: string; address: string }
export type PlaceDetails = {
  placeId: string
  name: string
  address: string
  latitude: number
  longitude: number
  district: string
  city: string
  websiteUri: string | null
  priceTier: string | null
  hours: unknown | null
}

export function looksLikeLink(q: string): boolean {
  return /^https?:\/\//i.test(q.trim())
}

export function hasKey(): boolean {
  return !!process.env.GOOGLE_PLACES_API_KEY
}

function key(): string {
  const k = process.env.GOOGLE_PLACES_API_KEY
  if (!k) throw new Error('GOOGLE_PLACES_API_KEY is missing')
  return k
}

function safeDecode(s: string): string {
  try { return decodeURIComponent(s.replace(/\+/g, ' ')) } catch { return s }
}

// Follow a short link by hand until it becomes the long google.com/maps/place/... address.
export async function expandMapsLink(url: string): Promise<string | null> {
  let cur = url.trim()
  for (let i = 0; i < 6; i++) {
    let u: URL
    try { u = new URL(cur) } catch { return null }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!MAPS_HOST.test(u.hostname)) return null
    if (/\/maps\/place\//i.test(u.pathname)) return cur
    let res: Response
    try { res = await fetch(cur, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' } }) } catch { return null }
    const loc = res.headers.get('location')
    if (res.status >= 300 && res.status < 400 && loc) { cur = new URL(loc, cur).toString(); continue }
    return cur
  }
  return null
}

// The place name and pin a long Maps address carries (/maps/place/<name>/@lat,lng and !3d..!4d..).
export function hintFromMapsUrl(url: string): PlaceHint {
  let name: string | null = null
  let lat: number | null = null
  let lng: number | null = null
  const pl = url.match(/\/maps\/place\/([^/@?]+)/i)
  if (pl) {
    const n = safeDecode(pl[1]).trim()
    if (n && !/^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/.test(n)) name = n
  }
  const pin = url.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)
  if (pin) { lat = parseFloat(pin[1]); lng = parseFloat(pin[2]) }
  if (lat == null) {
    const at = url.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
    if (at) { lat = parseFloat(at[1]); lng = parseFloat(at[2]) }
  }
  return { name, lat, lng }
}

type RawPlace = { id?: string; displayName?: { text?: string }; formattedAddress?: string }

async function textSearch(textQuery: string, center: { latitude: number; longitude: number }, radius: number): Promise<PlaceCandidate[]> {
  const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': key(),
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress',
    },
    body: JSON.stringify({
      textQuery,
      languageCode: 'en',
      maxResultCount: 5,
      locationBias: { circle: { center, radius } },
    }),
    cache: 'no-store',
  })
  const data = (await res.json()) as { error?: { message?: string }; places?: RawPlace[] }
  if (data.error) throw new Error(`Google Places: ${data.error.message}`)
  return (data.places ?? [])
    .filter((p) => p.id)
    .map((p) => ({ placeId: p.id as string, name: p.displayName?.text || '', address: p.formattedAddress || '' }))
}

// Type a name ("Sho Ryu Ramen"), or paste a Google Maps link. Results: ok | none | no_name (a link with no place name).
export async function findCandidates(query: string): Promise<{ result: 'ok' | 'none' | 'no_name'; hits: PlaceCandidate[] }> {
  const q = query.trim()
  if (looksLikeLink(q)) {
    const full = await expandMapsLink(q)
    const hint = full ? hintFromMapsUrl(full) : { name: null, lat: null, lng: null }
    if (!hint.name) return { result: 'no_name', hits: [] }
    const center = hint.lat != null && hint.lng != null ? { latitude: hint.lat, longitude: hint.lng } : BANGKOK
    const radius = hint.lat != null ? 500 : 50000
    const hits = await textSearch(hint.name, center, radius)
    return { result: hits.length ? 'ok' : 'none', hits }
  }
  const hits = await textSearch(`${q} Bangkok`, BANGKOK, 50000)
  return { result: hits.length ? 'ok' : 'none', hits }
}

// ---- address pieces (same rules as sporkit-app scripts/place-address.js) ----
const PREFIX = /^(khet|khwaeng|amphoe|tambon)\s+/i
const PROVINCE_PREFIX = /^(changwat)\s+|\s+province$/gi
type Component = { types?: string[]; longText?: string }
function component(components: Component[] | undefined, type: string): string {
  return components?.find((c) => c.types?.includes(type))?.longText || ''
}
function districtAndCity(components: Component[] | undefined): { district: string; city: string } {
  const rawDistrict =
    component(components, 'sublocality_level_1') ||
    component(components, 'locality') ||
    component(components, 'administrative_area_level_2')
  const district = rawDistrict.replace(PREFIX, '').trim()
  const province = component(components, 'administrative_area_level_1').replace(PROVINCE_PREFIX, '').trim()
  const isBangkok = !province || /^(bangkok|krung thep(\s+maha\s+nakhon)?)$/i.test(province)
  return { district, city: isBangkok ? 'Bangkok' : province }
}

const PRICE_TIER: Record<string, string> = {
  PRICE_LEVEL_INEXPENSIVE: 'budget',
  PRICE_LEVEL_MODERATE: 'mid',
  PRICE_LEVEL_EXPENSIVE: 'upscale',
  PRICE_LEVEL_VERY_EXPENSIVE: 'fine_dining',
}

// The full record of ONE place (address pieces, pin, hours, price). Read again here so nothing the browser sends is trusted.
export async function fetchPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
  if (!PLACE_ID.test(placeId)) return null
  const res = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}?languageCode=en`, {
    headers: {
      'X-Goog-Api-Key': key(),
      'X-Goog-FieldMask': 'id,displayName,formattedAddress,location,addressComponents,websiteUri,priceLevel,regularOpeningHours',
    },
    cache: 'no-store',
  })
  const p = (await res.json()) as {
    error?: unknown
    id?: string
    displayName?: { text?: string }
    formattedAddress?: string
    location?: { latitude?: number; longitude?: number }
    addressComponents?: Component[]
    websiteUri?: string
    priceLevel?: string
    regularOpeningHours?: unknown
  }
  if (p.error || !p.id || p.location?.latitude == null || p.location?.longitude == null) return null
  const { district, city } = districtAndCity(p.addressComponents)
  return {
    placeId: p.id,
    name: p.displayName?.text || '',
    address: p.formattedAddress || '',
    latitude: p.location.latitude,
    longitude: p.location.longitude,
    district,
    city,
    websiteUri: p.websiteUri || null,
    priceTier: (p.priceLevel && PRICE_TIER[p.priceLevel]) || null,
    hours: p.regularOpeningHours ?? null,
  }
}
