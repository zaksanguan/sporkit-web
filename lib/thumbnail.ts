// YouTube does not make a maxresdefault picture for every video: for those the address answers 404 and a
// link preview shows no image. For a YouTube thumbnail ending in maxresdefault we ask once whether it exists
// and fall back to hqdefault (always there). Any other address, and any failure of the check, is used as is.
export type Thumb = { url: string; width: number; height: number }

const MAXRES = /maxresdefault(\.\w+)$/

export async function resolveThumbnail(url: string): Promise<Thumb> {
  const full: Thumb = { url, width: 1280, height: 720 }
  if (!MAXRES.test(url) || !/^https:\/\/(i|img)\.ytimg\.com\/|^https:\/\/img\.youtube\.com\//.test(url)) return full
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(2500), next: { revalidate: 86400 } })
    if (res.ok) return full
    if (res.status === 404) return { url: url.replace(MAXRES, 'hqdefault$1'), width: 480, height: 360 }
  } catch {
    // check failed: keep the original address
  }
  return full
}
