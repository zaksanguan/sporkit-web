'use client'

import { useEffect, useState } from 'react'

// Two hiccups are not real failures, so the page handles them quietly instead of showing the error card:
//  - "network error": the one-minute re-read could not reach the server (Wi-Fi blip, Mac waking from sleep).
//    It tries again a few seconds later, up to 3 times.
//  - "Server Action ... was not found": the tab still holds the old code after a deploy. One reload fetches
//    the new code (never twice within 30 s, so it cannot loop).
// Anything else, or a hiccup that does not clear, still shows the card with the details.
const NETWORK = /network error|failed to fetch|load failed|networkerror|fetch failed/i
const STALE = /server action .* was not found|failed to find server action/i
const RETRY_DELAYS = [4000, 8000, 15000]

function readNum(key: string): number {
  try {
    return Number(window.sessionStorage.getItem(key) || 0)
  } catch {
    return 0
  }
}
function writeNum(key: string, value: number) {
  try {
    window.sessionStorage.setItem(key, String(value))
  } catch {}
}

// What to do about this error right now: 'reload', 'wait' (quiet retry) or 'show' (the card).
function planFor(message: string): { kind: 'reload' } | { kind: 'wait'; delay: number } | { kind: 'show' } {
  if (typeof window === 'undefined') return { kind: 'show' }
  const now = Date.now()
  if (STALE.test(message)) {
    return now - readNum('adm_stale_reload_at') > 30000 ? { kind: 'reload' } : { kind: 'show' }
  }
  if (NETWORK.test(message)) {
    // The count starts over when the last quiet try was more than 2 minutes ago.
    const tries = now - readNum('adm_net_retry_at') > 120000 ? 0 : readNum('adm_net_retry_count')
    if (tries < RETRY_DELAYS.length) return { kind: 'wait', delay: RETRY_DELAYS[tries] }
  }
  return { kind: 'show' }
}

// Shown instead of the website's blank "This page couldn't load" when anything on an admin page fails.
// It tells Zak what failed (message and code) so the cause can be found, and "Try again" re-reads the page
// without a full reload. Admin only: it sits inside app/admin, so the public site is not touched.
export default function AdminError({
  error,
  retry,
}: {
  error: Error & { digest?: string }
  retry: () => void
}) {
  const [plan] = useState(() => planFor(error.message || ''))

  useEffect(() => {
    console.error('admin page failed', error)
    if (plan.kind === 'reload') {
      writeNum('adm_stale_reload_at', Date.now())
      window.location.reload()
      return
    }
    if (plan.kind === 'wait') {
      const now = Date.now()
      const tries = now - readNum('adm_net_retry_at') > 120000 ? 0 : readNum('adm_net_retry_count')
      writeNum('adm_net_retry_count', tries + 1)
      writeNum('adm_net_retry_at', now)
      const t = setTimeout(() => retry(), plan.delay)
      return () => clearTimeout(t)
    }
  }, [error, plan, retry])

  const when = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', hour12: false })
  const where = typeof window !== 'undefined' ? window.location.pathname + window.location.search : ''

  if (plan.kind !== 'show') {
    return (
      <div className="wrap">
        <p className="lbl" style={{ marginTop: '8vh' }} role="status">
          {plan.kind === 'reload' ? 'Updating…' : 'Reconnecting…'}
        </p>
      </div>
    )
  }

  return (
    <div className="wrap">
      <div className="card" style={{ marginTop: '8vh' }} role="alert">
        <div className="pt">■ This admin page could not load</div>
        <p className="lbl" style={{ marginTop: 8 }}>
          Something failed while the page was being read. Try again first. If it keeps happening, copy the lines below and send them to Claude.
        </p>
        <pre
          style={{
            marginTop: 14,
            padding: 12,
            borderRadius: 10,
            border: '0.5px solid var(--border)',
            background: 'var(--surface-1)',
            color: 'var(--text-secondary)',
            fontSize: 13,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            userSelect: 'all',
          }}
        >
          {`Message: ${error.message || '(none)'}\nCode: ${error.digest ?? '(none)'}\nPage: ${where}\nTime (Bangkok): ${when}`}
        </pre>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
          <button className="tab on" type="button" onClick={() => retry()}>
            Try again
          </button>
          <button className="tab" type="button" onClick={() => window.location.reload()}>
            Reload page
          </button>
        </div>
      </div>
    </div>
  )
}
