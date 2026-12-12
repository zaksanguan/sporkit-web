'use client'

import { CARD_CLASS, StatusPill } from './status'
import { ClaimsEntry, ClaimsPage } from './ClaimsPanel'
import { ReportsPage } from './ReportsPanel'
import { USER_ICONS } from './userIcons'
import { saveStoreDownloads } from './actions'
import type { Level } from './status'
import type { UserStats } from './userStats'
import { useState, useTransition } from 'react'
import { useRouter, usePathname } from 'next/navigation'

type Row = [string, string]
const n = (x: number) => x.toLocaleString('en-US')
const cmp = (w: { period: number; prev: number | null }): Row[] => (w.prev === null ? [['In total', n(w.period)]] : [['This period', n(w.period)], ['Previous period', n(w.prev)]])
const plural = (x: number, one: string, many: string) => (x === 1 ? one : many)
const days = (d: number | null) => (d === null ? '-' : d === 0 ? 'Today' : d + (d === 1 ? ' day' : ' days'))

function C({ icon, title, cap, big, rows, note, level = 'fine', onOpen, children }: { icon: string; title: string; cap: string; big: string; rows: Row[]; note?: string; level?: Level; onOpen?: () => void; children?: React.ReactNode }) {
  return (
    <div className={CARD_CLASS[level]}>
      <div className="hd">
        <span className="ttl"><span className="lg u">{USER_ICONS[icon]}</span><b>{title}</b></span>
        <StatusPill level={level} />
      </div>
      <div className="lbl cap">{cap}</div>
      <div className="big">{big}</div>
      <div className="rows">
        {rows.map(([l, v]) => (
          <div className="row" key={l}><span>{l}</span><b>{v}</b></div>
        ))}
      </div>
      {note ? <div className="lbl" style={{ marginTop: 8 }}>{note}</div> : null}
      {children}
      {onOpen ? <button className="detail-link" onClick={onOpen}>View details</button> : null}
    </div>
  )
}

const MSG: Record<string, string> = {
  saved: 'Saved.', nothing: 'Type at least one number.', bad_number: 'Numbers only, please.',
  lower_than_before: 'That is lower than the last number you typed for that store. Totals only go up, so check it.', error: 'Could not save. Try again.',
}
function DownloadsForm() {
  const router = useRouter()
  const [ios, setIos] = useState('')
  const [android, setAndroid] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, startBusy] = useTransition()
  const save = () => startBusy(async () => {
    const r = await saveStoreDownloads(ios, android)
    setMsg(MSG[r.result] ?? 'Could not save. Try again.')
    if (r.result === 'saved') { setIos(''); setAndroid(''); router.refresh() }
  })
  const box = { width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--surface-1)', color: 'var(--text-primary)', font: 'inherit', fontSize: 16 } as const
  return (
    <div style={{ marginTop: 12 }}>
      <div className="lbl">Type the current totals from the stores</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <input style={box} inputMode="numeric" placeholder="App Store total" aria-label="App Store total" value={ios} onChange={(e) => setIos(e.target.value)} />
        <input style={box} inputMode="numeric" placeholder="Google Play total" aria-label="Google Play total" value={android} onChange={(e) => setAndroid(e.target.value)} />
      </div>
      <button className="detail-link" disabled={busy || (ios.trim() === '' && android.trim() === '')} onClick={save}>{busy ? 'Saving...' : 'Save totals'}</button>
      {msg ? <div className="lbl" style={{ marginTop: 6 }}>{msg}</div> : null}
    </div>
  )
}

export default function UsersPanel({ s }: { s: UserStats }) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  const [choice, setChoice] = useState<string | null>(null)
  const [claimsOpen, setClaimsOpen] = useState(false)
  const [reportsOpen, setReportsOpen] = useState(false)
  const shown = pending && choice ? choice : String(s.period)
  const waitingCount = s.health.claims + s.health.reports
  const level: Level = s.health.level
  const waitingAny = level !== 'fine'
  // Same limits as the checker: claims Watch 1 day / Act now 5; reports Watch 1 day / Act now 3.
  const lvl = (d: number | null, watchAt: number, actAt: number): Level => (d === null ? 'fine' : d >= actAt ? 'act' : d >= watchAt ? 'watch' : 'fine')
  const claimsLevel = s.health.claims > 0 ? lvl(s.health.claimsOldestDays, 1, 5) : 'fine'
  const reportsLevel = s.health.reports > 0 ? lvl(s.health.reportsOldestDays, 1, 3) : 'fine'
  const claimsCard = <ClaimsEntry items={s.health.claimItems} onOpen={() => setClaimsOpen(true)} />
  const reportsCard = (
    <C icon="reports" title="Reports" cap="People reported a video, review, restaurant or user" big={n(s.health.reports)} level={reportsLevel}
       rows={[['Oldest report', days(s.health.reportsOldestDays)]]} onOpen={s.health.reports > 0 ? () => setReportsOpen(true) : undefined} />
  )
  if (reportsOpen) return <ReportsPage items={s.health.reportItems} onBack={() => setReportsOpen(false)} />
  if (claimsOpen) return <ClaimsPage items={s.health.claimItems} onBack={() => setClaimsOpen(false)} />
  return (
    <div>
      {s.error ? (
        <div className="card"><b>Can&apos;t read the user numbers</b><div className="lbl">Reason: {s.error}</div></div>
      ) : (
        <>
          <div className={'card summary ' + (level === 'act' ? 'ac-b' : level === 'watch' ? 'wa-b' : '')}>
            <StatusPill level={level} />
            <div className="sum-stats">
              <div className="sum-s"><span className="sum-n">{s.health.claims}</span><span className="sum-l">{plural(s.health.claims, 'Claim waiting', 'Claims waiting')}</span></div>
              <div className="sum-s"><span className="sum-n">{s.health.reports}</span><span className="sum-l">{plural(s.health.reports, 'Report waiting', 'Reports waiting')}</span></div>
            </div>
            <div className="sum-adv">
              <div className="sum-note">{level === 'act' ? 'Something has waited too long. Deal with it now: they stay here until you do.' : level === 'watch' ? 'Something has waited more than a day. They stay here until you deal with them.' : waitingCount > 0 ? 'New today, nothing is late yet. You get a reminder if it waits more than a day.' : 'Nothing is waiting for you. Claims and reports are all reviewed.'}</div>
              {s.health.claims > 0 && waitingAny ? (
                <div className="adv">
                  <b>Restaurant claims</b>
                  <div>An owner asked to claim a restaurant and is waiting for an answer.</div>
                  <ol><li>Press View details on the Claims card and open the proof.</li><li>Type the owner&apos;s SporkIt username and press Approve, or press Reject.</li></ol>
                </div>
              ) : null}
              {s.health.reports > 0 && waitingAny ? (
                <div className="adv">
                  <b>User reports</b>
                  <div>People reported a video, review, restaurant or user.</div>
                  <ol><li>Press View details on the Reports card and read each report.</li><li>Press Mark as handled once you dealt with it, or Dismiss if nothing was wrong.</li></ol>
                </div>
              ) : null}
              {s.health.list.length > 0 ? (
                <div className="wlist">
                  <b>Waiting now</b>
                  {s.health.list.map((it) => (
                    <div className="wrow" key={it.kind + it.id}>
                      <div className="wmain">
                        <div className="wt">{it.title}</div>
                        <div className="wd">{it.detail}</div>
                      </div>
                      <div className="wside">
                        <span className="wage">{days(it.ageDays)}</span>
                        {it.link ? <a href={it.link.url} target="_blank" rel="noopener noreferrer">{it.link.label}</a> : null}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
          <div className="sec">Requires attention</div>
          {claimsLevel !== 'fine' || reportsLevel !== 'fine' ? (
            <div className="grid">
              {claimsLevel !== 'fine' ? claimsCard : null}
              {reportsLevel !== 'fine' ? reportsCard : null}
            </div>
          ) : (
            <div className="card summary">
              <StatusPill level="fine" />
              <div><div className="sum-t">Nothing requires attention right now</div></div>
            </div>
          )}
          <div className="sec secrow">
            <span>Activity</span>
            <label className="per">
              <span>Period</span>
              <span className="selw">
              <select value={shown} onChange={(e) => { const v = e.target.value; setChoice(v); startTransition(() => router.replace(`${pathname}?days=${v}`)) }} aria-label="Period">
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
                <option value="all">All time</option>
              </select>
              <svg className="chev" viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M216.49,104.49l-80,80a12,12,0,0,1-17,0l-80-80a12,12,0,0,1,17-17L128,159l71.51-71.52a12,12,0,0,1,17,17Z" /></svg>
            </span>
            </label>
          </div>
          <div className="grid" style={{ opacity: pending ? 0.5 : 1, transition: 'opacity .15s' }}>
            {s.downloads ? (
              <C icon="installs" title="Downloads" cap="Store downloads, total" big={s.downloads.total === null ? '-' : n(s.downloads.total)}
                rows={[['This period', s.downloads.period === null ? '-' : n(s.downloads.period)], ['iPhone', s.downloads.ios === null ? '-' : n(s.downloads.ios)], ['Android', s.downloads.android === null ? '-' : n(s.downloads.android)], ['Last typed', s.downloads.updated ? new Date(s.downloads.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' }) : '-']]}
                note="Typed by hand from App Store Connect and Play Console. Apple and Google do not share this with our database.">
                <DownloadsForm />
              </C>
            ) : (
              <C icon="installs" title="Downloads" cap="Not available yet" big="-" rows={[]}
                note="Needs the SQL file admin_store_downloads.sql to be run once in Supabase." />
            )}
            {s.installs ? (
              <C icon="installs" title="Opened the app" cap="New phones that opened the app today" big={n(s.installs.today)}
                rows={[...cmp(s.installs), ['Sign-ups (same period)', n(s.people.period)], ['All phones', n(s.installs.total)], ['iPhones', n(s.installs.ios)], ['Android', n(s.installs.android)]]}
                note="Counted from Dec 12, only phones that opened the app." />
            ) : (
              <C icon="installs" title="Opened the app" cap="Not available yet" big="-" rows={[['Sign-ups (same period)', n(s.people.period)]]}
                note="The install numbers need the SQL file admin_install_stats.sql to be run once in Supabase." />
            )}
            <C icon="people" title="Users" cap="New sign-ups today" big={n(s.people.today)}
              rows={[...cmp(s.people), ['Total users', n(s.people.total)], ['Owners', n(s.people.owners)], ['iPhones with notifications on', n(s.people.pushIos)], ['Android with notifications on', n(s.people.pushAndroid)]]} />
            <C icon="posting" title="Posting" cap="Posts today" big={n(s.posting.today)}
              rows={[...cmp(s.posting), [`${plural(s.posting.posters, 'User', 'Users')} who posted`, n(s.posting.posters)], ['Full posts', n(s.posting.full)], [`${plural(s.posting.fullUsers, 'User', 'Users')} with a full post`, n(s.posting.fullUsers)]]} />
            <C icon="sporking" title="Sporking" cap="Sporks today" big={n(s.sporking.today)}
              rows={[...cmp(s.sporking), ['With a review', n(s.sporking.reviews)], ['Full reviews', n(s.sporking.full)], [`${plural(s.sporking.fullUsers, 'User', 'Users')} with a full review`, n(s.sporking.fullUsers)]]} />
            <C icon="viewing" title="Viewing" cap="Views today" big={n(s.viewing.today)}
              rows={[...cmp(s.viewing)]}
              note="Counts uploaded videos only, watched 3 seconds by signed-in people." />
            {claimsLevel === 'fine' ? claimsCard : null}
            {reportsLevel === 'fine' ? reportsCard : null}
          </div>
          <div className="lbl" style={{ marginTop: 14 }}>Coming after launch: page stats, the sign-up funnel and failing screens.</div>
        </>
      )}
    </div>
  )
}
