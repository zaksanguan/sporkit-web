'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { decideClaim } from './actions'
import { CARD_CLASS, StatusPill } from './status'
import { USER_ICONS } from './userIcons'
import type { Level } from './status'
import type { ClaimItem } from './userStats'

const PROOF_WORDS: Record<string, string> = { utility_bill: 'Utility bill', business_registration: 'Business registration', license: 'License', other: 'Other proof' }
const ROLE_WORDS: Record<string, string> = { owner: 'Owner', manager: 'Manager', other: 'Other' }
const MSG: Record<string, string> = {
  approved: 'Approved. The owner gets a notification.',
  rejected: 'Rejected.',
  not_found: 'This claim no longer exists. Refresh the page.',
  not_pending: 'This claim was already decided. Refresh the page.',
  no_restaurant: 'This claim is not tied to a restaurant, so it cannot be approved here.',
  already_claimed: 'This restaurant already has an approved owner.',
  need_account: 'Type the owner\'s SporkIt username first.',
  user_not_found: 'No SporkIt account has that username.',
  not_owner_account: 'That account is not an owner account (it was not created through "Claim your restaurant").',
  user_not_active: 'That account is suspended or banned.',
  owns_other: 'That account already owns a different restaurant.',
  other_pending: 'Someone else has a pending claim in the app for this restaurant. Decide that one first.',
  error: 'Something went wrong. Nothing was changed.',
}
const age = (d: number | null) => (d === null ? '' : d === 0 ? 'Today' : d === 1 ? '1 day ago' : `${d} days ago`)

function ClaimCard({ it }: { it: ClaimItem }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [user, setUser] = useState(it.linkedUsername ?? '')
  const [ask, setAsk] = useState<'approve' | 'reject' | null>(null)
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)

  const noRestaurant = !it.restaurantId
  const needName = !user.trim()
  const approveBlock = noRestaurant ? 'No restaurant is attached to this claim.' : needName ? "Type the owner's SporkIt username to approve." : ''

  function run(approve: boolean) {
    if (!it.requestId) return
    start(async () => {
      const r = await decideClaim(it.requestId!, approve, approve ? user : undefined)
      setMsg(MSG[r.result] ?? MSG.error)
      setAsk(null)
      if (r.result === 'approved' || r.result === 'rejected' || r.result === 'not_pending' || r.result === 'not_found') {
        setDone(true)
        router.refresh()
      }
    })
  }

  return (
    <div className="card claimrow">
      <div className="claimmain">
      <div className="claimhd">
        <b className="claimname">{it.restaurantName}</b>
        <span className="lbl">{age(it.ageDays)}</span>
      </div>
      {it.address ? <div className="lbl">{it.address}</div> : null}
      <div className="rows">
        {it.requestId ? (
          <>
            <div className="row"><span>From</span><b>{[it.requesterName, it.requesterRole ? ROLE_WORDS[it.requesterRole] ?? it.requesterRole : null].filter(Boolean).join(', ') || '-'}</b></div>
            <div className="row"><span>Contact</span><b>{it.contact ?? '-'}</b></div>
            <div className="row"><span>Proof</span><b>{PROOF_WORDS[it.proofType ?? ''] ?? it.proofType ?? '-'}</b></div>
            {it.notes ? <div className="row"><span>Notes</span><b>{it.notes}</b></div> : null}
          </>
        ) : null}
        <div className="row"><span>Live videos</span><b>{it.liveVideos}</b></div>
        <div className="row"><span>App account</span><b>{it.linkedUsername ? '@' + it.linkedUsername : 'Not linked'}</b></div>
      </div>
      </div>
      <div className="claimside">
      {it.requestId ? (
        <>
          {!done ? (
            <label className="claimfield">
              <span><b>Type the owner&apos;s SporkIt username</b> to give them this restaurant (their app account, no spaces)</span>
              <input type="text" value={user} onChange={(e) => { setUser(e.target.value); setMsg('') }} placeholder="for example ruenpae1" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} disabled={busy} />
            </label>
          ) : null}
          {ask ? <div className="claimask">{ask === 'approve' ? `Approve ${it.restaurantName} for @${user.trim().replace(/^@/, '')}? They get the green check and can edit the listing.` : `Reject this claim for ${it.restaurantName}? The sender is not told by email.`}</div> : null}
          <div className="claimactions">
            {it.proofUrl ? (
              <a className="ybtn" href={it.proofUrl} target="_blank" rel="noopener noreferrer">Open proof</a>
            ) : (
              <span className="lbl">The proof file could not be opened. It may still be uploading, or was deleted.</span>
            )}
            {!done ? (
              ask ? (
                <div className="claimbtns">
                  <button type="button" className="ybtn" onClick={() => setAsk(null)} disabled={busy}>Cancel</button>
                  <button type="button" className="ybtn yprim" onClick={() => run(ask === 'approve')} disabled={busy}>{busy ? 'Saving...' : ask === 'approve' ? 'Yes, approve' : 'Yes, reject'}</button>
                </div>
              ) : (
                <div className="claimbtns">
                  <button type="button" className="ybtn" onClick={() => { setMsg(''); setAsk('reject') }} disabled={busy}>Reject</button>
                  <button type="button" className="ybtn yprim" onClick={() => { setMsg(''); setAsk('approve') }} disabled={busy || !!approveBlock}>Approve</button>
                </div>
              )
            ) : null}
          </div>
          {!ask && !done && approveBlock ? <div className="lbl" style={{ textAlign: 'right' }}>{approveBlock}</div> : null}
        </>
      ) : (
        <div className="lbl" style={{ marginTop: 10 }}>Waiting for the owner to send proof from the app or the website. Nothing to approve yet.</div>
      )}
      {msg ? <div className="claimmsg" role="status">{msg}</div> : null}
      </div>
    </div>
  )
}

// Small card on the Users tab: count + button that opens the full-screen Claims page (same pattern as Leftover files).
export function ClaimsEntry({ items, onOpen }: { items: ClaimItem[]; onOpen: () => void }) {
  const count = items.length
  const oldest = count ? Math.max(...items.map((i) => i.ageDays ?? 0)) : 0
  // Same limits as the checker: Watch after 1 day, Act now at 5 days.
  const level: Level = count === 0 ? 'fine' : oldest >= 5 ? 'act' : oldest >= 1 ? 'watch' : 'fine'
  return (
    <div className={CARD_CLASS[level]}>
      <div className="hd">
        <span className="ttl"><span className="lg u">{USER_ICONS.claims}</span><b>Claims to review</b></span>
        <StatusPill level={level} />
      </div>
      <div className="lbl cap">Restaurant owners waiting</div>
      <div className="big">{count}</div>
      <div className="lbl">
        {count === 0
          ? 'No claims are waiting.'
          : `${count === 1 ? 'A restaurant owner is waiting for an answer.' : 'Restaurant owners are waiting for an answer.'} Oldest: ${age(oldest)}.`}
      </div>
      {count > 0 ? <button className="detail-link" onClick={onOpen}>View details</button> : null}
    </div>
  )
}

export function ClaimsPage({ items, onBack }: { items: ClaimItem[]; onBack: () => void }) {
  return (
    <div>
      <button className="back" onClick={onBack}>&larr; Back to Users</button>
      <div className="sec">Claims to review</div>
      {items.length === 0 ? (
        <div className="card"><div className="lbl">No claims are waiting.</div></div>
      ) : (
        items.map((it) => <ClaimCard key={(it.requestId ?? 'r') + (it.restaurantId ?? '')} it={it} />)
      )}
    </div>
  )
}
