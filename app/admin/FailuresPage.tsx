'use client'

import { StatusPill, CARD_CLASS, type Snapshot } from './status'
import { USER_ICONS } from './userIcons'

type Item = NonNullable<NonNullable<Snapshot['detail']>['items']>[number]

// "21 Dec, 14:05" in Bangkok time, so it matches the clock Zak lives by.
function when(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
}

// Details of the App failures card: one row per failure, newest first. Display only: nothing here sends an email or changes data.
export function FailuresPage({ c, items, onBack }: { c: Snapshot; items: Item[]; onBack: () => void }) {
  const link = c.detail?.link
  return (
    <div>
      <button className="back" onClick={onBack}>← Back to Users</button>
      <div className={CARD_CLASS[c.level]} style={{ marginBottom: 14 }}>
        <div className="hd">
          <span className="ttl"><span className="lg u">{USER_ICONS.failures}</span><b>App failures</b></span>
          <StatusPill level={c.level} />
        </div>
        <div className="big">{c.value}</div>
        <div className="lbl">Things that went wrong in the app in the last 24 hours, as Sentry heard about them. A freeze the app never reports does not show here. Sentry already emails you; this page never does.{c.detail?.capped ? ' Showing the newest 100 Sentry sent; there may be more.' : ''}</div>
      </div>
      <div className="sec">Newest first</div>
      <div className="card">
        {items.length === 0 ? <div className="lbl">Nothing went wrong in the last 24 hours.</div> : items.map((it, i) => (
          <div className="yrow" key={it.when + i} style={i === 0 ? { borderTop: 0 } : undefined}>
            <div className="ymain">
              <b>{it.crash ? 'Crash: ' : ''}{it.what}</b>
              <ul className="ylist">
                <li>When: {when(it.when)}</li>
                <li>Phone: {it.device}{it.version ? ` · app ${it.version}` : ''}</li>
                <li>Screen: {it.screen ?? 'Not recorded'}</li>
              </ul>
            </div>
            {it.url ? (
              <div className="yside"><a className="ybtn" href={it.url} target="_blank" rel="noopener noreferrer">Open in Sentry</a></div>
            ) : null}
          </div>
        ))}
      </div>
      {link ? <div className="lbl" style={{ marginTop: 10 }}><a href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a></div> : null}
    </div>
  )
}
