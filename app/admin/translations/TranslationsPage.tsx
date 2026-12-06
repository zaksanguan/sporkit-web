'use client'

import { screenOf } from './screenLabels'
import { useMemo, useState, useTransition } from 'react'
import { saveTranslation, setTranslationApproved, approveTranslations } from '../actions'
import { placeholderProblem } from '../../../lib/admin/translations'

export type TranslationRow = { key: string; text: string; english: string | null; approved: boolean; updated_at: string }

const PAGE = 25
const MSG: Record<string, string> = {
  not_found: 'That line was not found. Refresh the page.',
  empty: 'The Thai line cannot be empty.',
  too_long: 'That line is too long.',
  error: 'Something went wrong. Nothing was changed.',
}

function Line({ r, onChanged }: { r: TranslationRow; onChanged: () => void }) {
  const [busy, start] = useTransition()
  const [draft, setDraft] = useState(r.text)
  const [note, setNote] = useState('')
  const changed = draft.trim() !== r.text
  const problem = placeholderProblem(r.english, draft)

  function save() {
    setNote('')
    start(async () => {
      const out = await saveTranslation(r.key, draft)
      setNote(out.result === 'saved' ? 'Saved.' : out.message || MSG[out.result] || MSG.error)
      onChanged()
    })
  }
  function toggle() {
    setNote('')
    start(async () => {
      const out = await setTranslationApproved(r.key, !r.approved)
      if (MSG[out.result]) setNote(MSG[out.result])
      onChanged()
    })
  }

  return (
    <div className="card" style={{ marginBottom: 10, padding: '14px 16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--text-primary)' }}>{screenOf(r.key)}</div>
          <code style={{ fontSize: 12, color: 'var(--text-muted)', wordBreak: 'break-all' }}>{r.key}</code>
        </div>
        <span style={{ fontSize: 13, fontWeight: 600, color: r.approved ? 'var(--text-success)' : 'var(--text-secondary)' }}>
          {r.approved ? '✓ Approved (live in the app)' : '○ Not approved'}
        </span>
      </div>
      <div style={{ margin: '8px 0', color: 'var(--text-secondary)', whiteSpace: 'pre-wrap' }}>{r.english ?? <i>No English saved for this line</i>}</div>
      <textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        rows={Math.min(6, Math.max(2, Math.ceil(draft.length / 60)))}
        lang="th"
        disabled={busy}
        style={{ width: '100%', padding: '10px 12px', borderRadius: 10, border: '1px solid var(--border-strong)', background: 'var(--surface-1)', color: 'var(--text-primary)', font: 'inherit', fontSize: 16, resize: 'vertical' }}
      />
      {problem ? <div style={{ color: 'var(--text-danger)', fontSize: 13, marginTop: 6 }}>{problem}</div> : null}
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
        <button type="button" className={'tagchip' + (changed && !problem ? ' on' : '')} onClick={save} disabled={busy || !changed || !!problem}>Save</button>
        <button type="button" className="tagchip" onClick={toggle} disabled={busy || changed}>{r.approved ? 'Unapprove' : 'Approve'}</button>
        {changed ? <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Save before approving.{r.approved ? ' This line is live: saving changes the app within minutes.' : ''}</span> : null}
        {note ? <span style={{ fontSize: 13, color: note === 'Saved.' ? 'var(--text-success)' : 'var(--text-danger)' }}>{note}</span> : null}
      </div>
    </div>
  )
}

export default function TranslationsPage({ rows, problem, onChanged }: { rows: TranslationRow[]; problem: string; onChanged: () => void }) {
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | 'open' | 'approved'>('all')
  const [page, setPage] = useState(0)
  const [bulkBusy, startBulk] = useTransition()
  const [confirmBulk, setConfirmBulk] = useState(false)
  const [bulkNote, setBulkNote] = useState('')

  const approvedCount = rows.filter((r) => r.approved).length
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return rows.filter((r) => {
      if (filter === 'open' && r.approved) return false
      if (filter === 'approved' && !r.approved) return false
      if (!t) return true
      return r.key.toLowerCase().includes(t) || screenOf(r.key).toLowerCase().includes(t) || r.text.toLowerCase().includes(t) || (r.english ?? '').toLowerCase().includes(t)
    })
  }, [rows, q, filter])
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const at = Math.min(page, pages - 1)
  const shown = list.slice(at * PAGE, at * PAGE + PAGE)
  const toApprove = list.filter((r) => !r.approved && !placeholderProblem(r.english, r.text))

  function approveAll() {
    setBulkNote('')
    startBulk(async () => {
      const out = await approveTranslations(toApprove.map((r) => r.key))
      setConfirmBulk(false)
      setBulkNote(out.result === 'done' ? `Approved ${out.approved} lines${out.skipped ? `, skipped ${out.skipped} with a placeholder problem` : ''}.` : MSG.error)
      onChanged()
    })
  }

  return (
    <div>
      <div className="upd">
        <span className="pt">Thai translations</span>
        <span className="rt">{rows.length ? `${approvedCount} of ${rows.length} approved` : ''}</span>
      </div>
      {problem ? <div className="card"><b>Nothing to show yet</b><div className="lbl">{problem}</div></div> : null}
      {rows.length > 0 ? (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="lbl">An approved line is what people see in the app. Editing an approved line changes it within minutes, with no app update. Placeholders such as {'{{n}}'} must stay exactly as in the English.</div>
            <div className="mover" style={{ marginTop: 10 }}>
              <input type="text" value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} placeholder="Search by screen, key, English or Thai" aria-label="Search lines" />
            </div>
            <div className="tagchips" style={{ marginTop: 10 }} aria-label="Filter the list">
              <button type="button" className={'tagchip' + (filter === 'all' ? ' on' : '')} onClick={() => { setFilter('all'); setPage(0) }}>All ({rows.length})</button>
              <button type="button" className={'tagchip' + (filter === 'open' ? ' on' : '')} onClick={() => { setFilter('open'); setPage(0) }}>Not approved ({rows.length - approvedCount})</button>
              <button type="button" className={'tagchip' + (filter === 'approved' ? ' on' : '')} onClick={() => { setFilter('approved'); setPage(0) }}>Approved ({approvedCount})</button>
            </div>
          </div>
          <div className="card" style={{ marginBottom: 12 }}>
            {!confirmBulk ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <button type="button" className="tagchip" onClick={() => { setBulkNote(''); setConfirmBulk(true) }} disabled={bulkBusy || toApprove.length === 0}>Approve all shown ({toApprove.length})</button>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{toApprove.length === 0 ? 'Nothing left to approve in this list.' : 'Covers every not-approved line in the current search and filter, not just this page.'}</span>
                {bulkNote ? <span style={{ fontSize: 13, color: 'var(--text-success)' }}>{bulkNote}</span> : null}
              </div>
            ) : (
              <div>
                <div style={{ fontWeight: 600 }}>Approve {toApprove.length} lines?</div>
                <div className="lbl">They go live in the app within minutes. You can still edit or unapprove any line afterwards.</div>
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className="tagchip on" onClick={approveAll} disabled={bulkBusy}>{bulkBusy ? 'Approving...' : 'Yes, approve'}</button>
                  <button type="button" className="tagchip" onClick={() => setConfirmBulk(false)} disabled={bulkBusy}>Cancel</button>
                </div>
              </div>
            )}
          </div>
          {shown.length === 0 ? <div className="sum-l">No lines match.</div> : shown.map((r) => <Line key={r.key + r.updated_at} r={r} onChanged={onChanged} />)}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'center', margin: '14px 0' }}>
            <button type="button" className="tagchip" onClick={() => setPage(Math.max(0, at - 1))} disabled={at === 0}>Previous</button>
            <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Page {at + 1} of {pages} ({list.length} lines)</span>
            <button type="button" className="tagchip" onClick={() => setPage(Math.min(pages - 1, at + 1))} disabled={at >= pages - 1}>Next</button>
          </div>
        </>
      ) : null}
    </div>
  )
}
