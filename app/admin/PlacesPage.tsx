'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StatusPill, LOGOS, CARD_CLASS, type Snapshot } from './status'
import { setRestaurantState } from './actions'

// One row from the database function admin_place_report (supabase/sql/place_admin.sql).
export type PlaceItem = {
  kind: 'closed' | 'temporarily_closed' | 'reopened' | 'not_found'
  restaurant_id: string
  restaurant_name: string
  restaurant_status: string
  claimed: boolean
  live_videos: number
  google_state: string
  same_checks: number
  changed_at: string | null
  last_checked_at: string | null
  google_places_id: string | null
  address: string | null
}

type Action = 'close' | 'temp_close' | 'reopen' | 'dismiss'

const WHY: Record<PlaceItem['kind'], string> = {
  closed: 'Google says this place is permanently closed.',
  temporarily_closed: 'Google says this place is temporarily closed.',
  reopened: 'Marked temporarily closed here, but Google now says it is open again.',
  not_found: 'Google no longer has this place. It may have been removed or its Google listing changed.',
}

const MSG: Record<string, string> = {
  not_found: 'That restaurant was not found.',
  wrong_state: 'That restaurant has changed since this page loaded. Refresh and look again.',
  error: 'Something went wrong. Nothing was changed.',
}

const BUSY: Record<Action, string> = { close: 'Closing...', temp_close: 'Saving...', reopen: 'Reopening...', dismiss: 'Saving...' }

function mapsUrl(it: PlaceItem): string {
  if (it.google_places_id) return `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(it.google_places_id)}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${it.restaurant_name} ${it.address ?? ''}`.trim())}`
}

function Row({ it, first }: { it: PlaceItem; first: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState<Action | null>(null)

  function go(action: Action) {
    setNote('')
    setConfirm(false)
    setBusy(action)
    start(async () => {
      const r = await setRestaurantState(it.restaurant_id, action)
      if (MSG[r.result]) setNote(MSG[r.result])
      router.refresh()
    })
  }

  const label = (a: Action, text: string) => (pending && busy === a ? BUSY[a] : text)
  return (
    <div className="yrow" style={first ? { borderTop: 0 } : undefined}>
      <div className="ymain">
        <b>{it.restaurant_name}</b>
        <div className="lbl">{it.address || '(no address)'}</div>
        <ul className="ylist">
          <li>{WHY[it.kind]}</li>
          <li>{it.live_videos} live video{it.live_videos === 1 ? '' : 's'}</li>
          {it.claimed ? <li>Claimed by an owner. Check with them before closing.</li> : null}
        </ul>
        {confirm ? (
          <div className="lbl ynote">
            Close {it.restaurant_name}? Its videos disappear from the app. Sporks, History and Bites stay. Undoing it takes a database change.
          </div>
        ) : null}
        {note ? <div className="lbl ynote">{note}</div> : null}
      </div>
      <div className="yside">
        <a className="ybtn" href={mapsUrl(it)} target="_blank" rel="noopener noreferrer">Google Maps</a>
        {confirm ? (
          <>
            <button className="ybtn" onClick={() => setConfirm(false)} disabled={pending}>Cancel</button>
            <button className="ybtn yprim" onClick={() => go('close')} disabled={pending}>Yes, close it</button>
          </>
        ) : (
          <>
            {it.kind === 'reopened' ? (
              <button className="ybtn yprim" onClick={() => go('reopen')} disabled={pending}>{label('reopen', 'Reopen')}</button>
            ) : null}
            {it.kind === 'closed' || it.kind === 'not_found' ? (
              <button className="ybtn yprim" onClick={() => setConfirm(true)} disabled={pending}>Mark closed</button>
            ) : null}
            {it.kind === 'temporarily_closed' ? (
              <button className="ybtn yprim" onClick={() => go('temp_close')} disabled={pending}>{label('temp_close', 'Mark temporarily closed')}</button>
            ) : null}
            <button className="ybtn" onClick={() => go('dismiss')} disabled={pending}>{label('dismiss', "It's open, ignore")}</button>
          </>
        )}
      </div>
    </div>
  )
}

export default function PlacesPage({ c, items, onBack }: { c: Snapshot; items: PlaceItem[]; onBack: () => void }) {
  return (
    <div>
      <button className="back" onClick={onBack}>← Back to Services</button>
      <div className={CARD_CLASS[c.level]} style={{ marginBottom: 14 }}>
        <div className="hd">
          <span className="ttl">
            {LOGOS.restaurant_checks ? <span className="lg">{LOGOS.restaurant_checks}</span> : null}
            <b>Restaurants</b>
          </span>
          <StatusPill level={c.level} />
        </div>
        <div className="big">{c.value}</div>
        <div className="lbl">Every Monday the checker asks Google about each restaurant that has a live video. It only reports. Nothing changes until you press a button. Closing hides the restaurant's videos in the app; sporks, History and Bites stay.</div>
      </div>
      <div className="sec">To check</div>
      <div className="card">
        {items.length === 0 ? <div className="lbl">Nothing to check. The next check runs Monday 09:30 Bangkok.</div> : items.map((it, i) => <Row key={it.restaurant_id} it={it} first={i === 0} />)}
      </div>
    </div>
  )
}
