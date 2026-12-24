'use client'

import { CARD_CLASS, StatusPill } from './status'
import { ClaimsEntry, ClaimsPage } from './ClaimsPanel'
import { ReportsPage } from './ReportsPanel'
import { FailuresPage } from './FailuresPage'
import { USER_ICONS } from './userIcons'
import type { Level, Snapshot } from './status'
import type { UserStats } from './userStats'
import { useState, useTransition } from 'react'
import { useRouter, usePathname } from 'next/navigation'

type Row = [string, string]
const n = (x: number) => x.toLocaleString('en-US')
const cmp = (w: { period: number; prev: number | null }): Row[] => (w.prev === null ? [['In total', n(w.period)]] : [['This period', n(w.period)], ['Previous period', n(w.prev)]])
const plural = (x: number, one: string, many: string) => (x === 1 ? one : many)
const days = (d: number | null) => (d === null ? '-' : d === 0 ? 'Today' : d + (d === 1 ? ' day' : ' days'))

function C({ icon, title, cap, big, rows, note, level = 'fine', onOpen }: { icon: string; title: string; cap: string; big: string; rows: Row[]; note?: string; level?: Level; onOpen?: () => void }) {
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
      {note ? <div className="lbl" style={{ marginTop: 8, whiteSpace: 'pre-line' }}>{note}</div> : null}
      {onOpen ? <button className="detail-link" onClick={onOpen}>View details</button> : null}
    </div>
  )
}

// One short line per store under the Downloads card (the detailed reason stays in the data, not on screen, except for unexpected errors).
function storeNote(d: UserStats['downloads']): string {
  const apple = d.iosState === 'ok' ? `App Store: numbers through ${d.through}`
    : d.iosState === 'waiting' ? (d.iosDetail === 'no_report_yet' ? 'App Store: report not created yet' : 'App Store: waiting for the first report')
    : d.iosState === 'error' ? "App Store: can't reach Apple" : 'App Store: not connected'
  const google = d.androidState === 'ok' ? `Google Play: numbers through ${d.androidThrough}`
    : d.androidState === 'waiting' ? 'Google Play: no report files yet'
    : d.androidState === 'error' ? (/ 403\b/.test(d.androidDetail ?? '') ? 'Google Play: no access yet' : "Google Play: can't reach Google")
    : 'Google Play: not connected'
  return `${apple}\n${google}\nApple runs 1-2 days behind, Google 3-7.`
}

export default function UsersPanel({ s, failures }: { s: UserStats; failures: Snapshot | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  const [choice, setChoice] = useState<string | null>(null)
  const [claimsOpen, setClaimsOpen] = useState(false)
  const [reportsOpen, setReportsOpen] = useState(false)
  const [failuresOpen, setFailuresOpen] = useState(false)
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
  // App failures: from the checker (Sentry, last 24 hours). Shown here only, it never sends an email.
  const fItems = failures?.detail?.items
  const fReadable = !!failures && Array.isArray(fItems)
  const failuresLevel: Level = failures ? failures.level : 'fine'
  const crashes = failures?.detail?.rows?.find((r) => r.label === 'Crashes')?.value ?? '0'
  const failuresCard = !failures ? (
    <C icon="failures" title="App failures" cap="Things that went wrong in the app, last 24 hours" big="-" rows={[]} note="Not reading yet. The checker has not saved this card." />
  ) : !fReadable ? (
    <C icon="failures" title="App failures" cap="Things that went wrong in the app, last 24 hours" big="-" level={failuresLevel}
       rows={[]} note={'Can\'t read Sentry. ' + (failures.detail?.rows?.[0]?.value ?? '')} />
  ) : (
    <C icon="failures" title="App failures" cap="Things that went wrong in the app, last 24 hours" big={failures.value} level={failuresLevel}
       rows={[['Crashes', crashes]]} note={fItems!.length === 0 ? 'Nothing went wrong in the last 24 hours.' : undefined}
       onOpen={fItems!.length > 0 ? () => setFailuresOpen(true) : undefined} />
  )
  if (failuresOpen && fItems) return <FailuresPage c={failures!} items={fItems} onBack={() => setFailuresOpen(false)} />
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
          {claimsLevel !== 'fine' || reportsLevel !== 'fine' || failuresLevel !== 'fine' ? (
            <div className="grid">
              {claimsLevel !== 'fine' ? claimsCard : null}
              {reportsLevel !== 'fine' ? reportsCard : null}
              {failuresLevel !== 'fine' ? failuresCard : null}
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
            <C icon="installs" title="Downloads" cap="Store downloads, total" big={s.downloads.total === null ? '-' : n(s.downloads.total)}
              rows={[
                ['This period', s.downloads.period === null ? '-' : n(s.downloads.period)],
                ['iPhone', s.downloads.ios === null ? '-' : n(s.downloads.ios)],
                ['Android', s.downloads.android === null ? '-' : n(s.downloads.android)],
                ['Installed and opened the app', s.installs ? n(s.installs.total) : '-'],
                ['Signed up', n(s.people.total)],
              ]}
              note={storeNote(s.downloads)} />
            <C icon="people" title="Users" cap="New sign-ups today" big={n(s.people.today)}
              rows={[...cmp(s.people), ['Total users', n(s.people.total)], ['Owners', n(s.people.owners)], ['iPhones with notifications on', n(s.people.pushIos)], ['Android with notifications on', n(s.people.pushAndroid)]]} />
            <C icon="posting" title="Posting" cap="Posts today" big={n(s.posting.today)}
              rows={[...cmp(s.posting), [`${plural(s.posting.posters, 'User', 'Users')} who posted`, n(s.posting.posters)], ['Full posts', n(s.posting.full)], [`${plural(s.posting.fullUsers, 'User', 'Users')} with a full post`, n(s.posting.fullUsers)]]} />
            <C icon="sporking" title="Sporking" cap="Sporks today" big={n(s.sporking.today)}
              rows={[...cmp(s.sporking), ['With a review', n(s.sporking.reviews)], ['Full reviews', n(s.sporking.full)], [`${plural(s.sporking.fullUsers, 'User', 'Users')} with a full review`, n(s.sporking.fullUsers)]]} />
            <C icon="viewing" title="Viewing" cap="Views today" big={n(s.viewing.today)}
              rows={[...cmp(s.viewing)]}
              note="Counts uploaded videos only, watched 3 seconds by signed-in people." />
            <C icon="share" title="Shared to a story" cap="Videos handed to Instagram or Facebook Stories today" big={s.storyShares ? n(s.storyShares.today) : '-'}
              rows={s.storyShares ? [...cmp(s.storyShares), ['Instagram', n(s.storyShares.instagram)], ['Facebook', n(s.storyShares.facebook)]] : []}
              note={s.storyShares ? 'Counted when the video is handed over; we cannot see if the story was then posted. Kept 90 days.' : 'Not reading yet. The story-share SQL has not been run.'} />
            {claimsLevel === 'fine' ? claimsCard : null}
            {reportsLevel === 'fine' ? reportsCard : null}
            {failuresLevel === 'fine' ? failuresCard : null}
          </div>
          <div className="lbl" style={{ marginTop: 14 }}>Coming after launch: page stats and the sign-up funnel.</div>
        </>
      )}
    </div>
  )
}
