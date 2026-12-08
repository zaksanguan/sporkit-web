'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { decideClaim } from './actions'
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
          {it.proofUrl ? (
            <a className="ybtn" href={it.proofUrl} target="_blank" rel="noopener noreferrer" style={{ marginTop: 10 }}>Open proof</a>
          ) : (
            <div className="lbl" style={{ marginTop: 10 }}>The proof file could not be opened. It may still be uploading, or was deleted.</div>
          )}
          {!done ? (
            <>
              <label className="claimfield">
                <span>Owner&apos;s SporkIt username (the account that will own the restaurant)</span>
                <input type="text" value={user} onChange={(e) => { setUser(e.target.value); setMsg('') }} placeholder="for example chiangmairuenpae" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={60} disabled={busy} />
              </label>
              {ask ? (
                <div className="claimask">
                  <div>{ask === 'approve' ? `Approve ${it.restaurantName} for @${user.trim().replace(/^@/, '')}? They get the green check and can edit the listing.` : `Reject this claim for ${it.restaurantName}? The sender is not told by email.`}</div>
                  <div className="claimbtns">
                    <button type="button" className="ybtn" onClick={() => setAsk(null)} disabled={busy}>Cancel</button>
                    <button type="button" className="ybtn yprim" onClick={() => run(ask === 'approve')} disabled={busy}>{busy ? 'Saving...' : ask === 'approve' ? 'Yes, approve' : 'Yes, reject'}</button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="claimbtns">
                    <button type="button" className="ybtn" onClick={() => { setMsg(''); setAsk('reject') }} disabled={busy}>Reject</button>
                    <button type="button" className="ybtn yprim" onClick={() => { setMsg(''); setAsk('approve') }} disabled={busy || !!approveBlock}>Approve</button>
                  </div>
                  {approveBlock ? <div className="lbl" style={{ marginTop: 6 }}>{approveBlock}</div> : null}
                </>
              )}
            </>
          ) : null}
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
  if (items.length === 0) return null
  const oldest = Math.max(...items.map((i) => i.ageDays ?? 0))
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="hd"><span className="ttl"><b>Claims to review</b></span></div>
      <div className="big">{items.length}</div>
      <div className="lbl">{items.length === 1 ? 'A restaurant owner is waiting for an answer.' : 'Restaurant owners are waiting for an answer.'} Oldest: {age(oldest)}.</div>
      <button className="detail-link" onClick={onOpen}>View details</button>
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
