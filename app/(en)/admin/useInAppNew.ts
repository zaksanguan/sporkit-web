'use client'

import { useCallback, useEffect, useState } from 'react'
import { loadInAppPosts } from './actions'

// How many in-app posts are new since the In-app posts tab was last open (issue #111). The "last opened" time is kept in this
// browser only. The first visit in a browser starts at zero. Counts the newest 25 posts, so more than that shows as "25+".
const KEY = 'sporkit_admin_inapp_seen'
const WINDOW = 25

function readSeen(): string | null {
  try { return window.localStorage.getItem(KEY) } catch { return null }
}
function writeSeen(v: string) {
  try { window.localStorage.setItem(KEY, v) } catch { /* private window: the count just starts again next time */ }
}

export function useInAppNew(viewing: boolean): string {
  const [label, setLabel] = useState('')

  const check = useCallback(async () => {
    const out = await loadInAppPosts(WINDOW)
    if (out.problem) return
    const newest = out.rows[0]?.created_at ?? new Date().toISOString()
    const seen = readSeen()
    if (viewing || seen === null) {
      writeSeen(newest)
      setLabel('')
      return
    }
    const n = out.rows.filter((r) => new Date(r.created_at).getTime() > new Date(seen).getTime()).length
    setLabel(n === 0 ? '' : n >= WINDOW ? `${WINDOW}+` : String(n))
  }, [viewing])

  useEffect(() => {
    check()
    const t = setInterval(() => { if (document.visibilityState === 'visible') check() }, 60000)
    return () => clearInterval(t)
  }, [check])

  return label
}
