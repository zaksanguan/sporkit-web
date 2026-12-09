'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { decideReport, hideReportedVideo } from './actions'
import type { ReportItem } from './userStats'

const KIND_WORDS: Record<string, string> = { video: 'Video', restaurant: 'Restaurant', user: 'User', spork: 'Review' }
const MSG: Record<string, string> = {
  handled: 'Marked as handled.',
  dismissed: 'Dismissed.',
  hidden: 'Video hidden and report closed.',
  hidden_and_notified: 'Video hidden, the person who posted it was told, and the report is closed.',
  already_hidden: 'This video was already hidden. Report closed.',
  video_not_found: 'This video no longer exists. Nothing was hidden.',
  not_a_video: 'This is not a video report.',
  not_found: 'This report no longer exists. Refresh the page.',
  not_pending: 'This report was already decided. Refresh the page.',
  error: 'Something went wrong. Nothing was changed.',
}
const age = (d: number | null) => (d === null ? '' : d === 0 ? 'Today' : d === 1 ? '1 day ago' : `${d} days ago`)

function ReportCard({ it }: { it: ReportItem }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [ask, setAsk] = useState<'handled' | 'dismiss' | 'hide' | null>(null)
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)

  function run(outcome: 'handled' | 'dismiss' | 'hide') {
    start(async () => {
      const r = outcome === 'hide' ? await hideReportedVideo(it.id) : await decideReport(it.id, outcome)
      setMsg(MSG[r.result] ?? MSG.error)
      setAsk(null)
      if (['handled', 'dismissed', 'hidden', 'hidden_and_notified', 'already_hidden', 'not_pending', 'not_found', 'video_not_found'].includes(r.result)) {
        setDone(true)
        router.refresh()
      }
    })
  }

  return (
    <div className="card claimrow">
      <div className="claimmain">
        <div className="claimhd">
          <b className="claimname">{it.title}</b>
          <span className="lbl">{age(it.ageDays)}</span>
        </div>
        <div className="lbl">{KIND_WORDS[it.contentType] ?? it.contentType} report</div>
        <div className="rows">
          <div className="row"><span>Reason</span><b>{it.reason}</b></div>
          {it.notes ? <div className="row"><span>Note</span><b>{it.notes}</b></div> : null}
          <div className="row"><span>Reported by</span><b>{it.reporter ?? '-'}</b></div>
        </div>
        {it.hiddenNote ? <div className="lbl" style={{ marginTop: 8 }}>{it.hiddenNote}</div> : null}
      </div>
      <div className="claimside">
        {ask ? <div className="claimask">{ask === 'hide' ? 'Hide this video and close the report? The video disappears from the app. Sporks and Bites stay. If it is an in-app post, the person who posted it is told.' : ask === 'handled' ? 'Mark this report as handled? It only closes the report. It does not hide anything.' : 'Dismiss this report? It means there was nothing wrong. The person who reported it is not told.'}</div> : null}
        <div className="claimactions">
          {it.watchUrl ? (
            <a className="ybtn" href={it.watchUrl} target="_blank" rel="noopener noreferrer">Watch video</a>
          ) : (
            <span className="lbl">The website has no page for this kind of report. Look it up in the app.</span>
          )}
          {!done ? (
            ask ? (
              <div className="claimbtns">
                <button type="button" className="ybtn" onClick={() => setAsk(null)} disabled={busy}>Cancel</button>
                <button type="button" className="ybtn yprim" onClick={() => run(ask)} disabled={busy}>{busy ? 'Saving...' : ask === 'hide' ? 'Yes, hide video' : ask === 'handled' ? 'Yes, handled' : 'Yes, dismiss'}</button>
              </div>
            ) : (
              <div className="claimbtns">
                {it.contentType === 'video' && !it.hiddenNote ? <button type="button" className="ybtn" onClick={() => { setMsg(''); setAsk('hide') }} disabled={busy}>Hide video</button> : null}
                <button type="button" className="ybtn" onClick={() => { setMsg(''); setAsk('dismiss') }} disabled={busy}>Dismiss</button>
                <button type="button" className="ybtn yprim" onClick={() => { setMsg(''); setAsk('handled') }} disabled={busy}>Mark as handled</button>
              </div>
            )
          ) : null}
        </div>
        {msg ? <div className="claimmsg" role="status">{msg}</div> : null}
      </div>
    </div>
  )
}

export function ReportsPage({ items, onBack }: { items: ReportItem[]; onBack: () => void }) {
  return (
    <div>
      <button className="back" onClick={onBack}>&larr; Back to Users</button>
      <div className="sec">Reports</div>
      {items.length === 0 ? (
        <div className="card"><div className="lbl">No reports are waiting.</div></div>
      ) : (
        items.map((it) => <ReportCard key={it.id} it={it} />)
      )}
    </div>
  )
}
