'use client'

import { useEffect } from 'react'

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
  useEffect(() => {
    console.error('admin page failed', error)
  }, [error])

  const when = new Date().toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', hour12: false })
  const where = typeof window !== 'undefined' ? window.location.pathname + window.location.search : ''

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
