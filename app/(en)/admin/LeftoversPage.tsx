'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StatusPill, LOGOS, CARD_CLASS, type Snapshot } from './status'
import { deleteLeftoverFiles, listBunnyLeftovers, deleteBunnyLeftovers, type BunnyLeftover } from './actions'
import Loading from './Loading'

// One row from the database function admin_leftover_files (supabase/sql/leftover_files.sql).
export type LeftoverItem = {
  bucket: string
  name: string
  size_bytes: number
  created_at: string
  reason: string
}

const BUCKET: Record<string, string> = {
  'claim-proofs': 'Claim proofs',
  avatars: 'Profile photos',
  'post-photos': 'Post photos and covers',
}

const BUNNY_MSG: Record<string, string> = {
  nothing: 'Nothing was deleted. Those videos are no longer on the leftover list.',
  looks_wrong: 'Too many videos look unused, which is unusual, so nothing was deleted. Check Bunny by hand.',
  error: 'Something went wrong. Nothing more was deleted.',
}

const MSG: Record<string, string> = {
  nothing: 'Nothing was deleted. Those files are no longer on the leftover list (refresh the page).',
  confirm_needed: 'Type the group name to confirm.',
  error: 'Something went wrong. Nothing more was deleted.',
}

function size(bytes: number): string {
  if (!bytes) return 'size unknown'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function age(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86400000)
  if (!Number.isFinite(days) || days < 1) return 'today'
  return days === 1 ? '1 day old' : `${days} days old`
}

// "29 of 36" from the card rows; unknown = treat the group as looking wrong (the safer side).
function looksWrong(c: Snapshot, bucket: string): boolean {
  const row = c.detail?.rows?.find((r) => r.label === bucket)
  const m = row ? /^(\d+) of (\d+)$/.exec(row.value) : null
  if (!m) return true
  const left = Number(m[1])
  const total = Number(m[2])
  return total >= 10 && left / total > 0.3
}

// Public buckets (avatars, post-photos) can be shown as a picture; a private bucket or a missing file just shows no picture.
function publicUrl(it: LeftoverItem): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!base || it.bucket === 'claim-proofs') return null
  return `${base}/storage/v1/object/public/${it.bucket}/${it.name.split('/').map(encodeURIComponent).join('/')}`
}

function Thumb({ it }: { it: LeftoverItem }) {
  const [failed, setFailed] = useState(false)
  const url = publicUrl(it)
  if (!url || failed) return null
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the picture in a new tab" style={{ flex: '0 0 auto' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={url} alt="" width={56} height={56} loading="lazy" onError={() => setFailed(true)} style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 10, display: 'block', background: 'var(--bg-neutral)' }} />
    </a>
  )
}

function FileRow({ it, first }: { it: LeftoverItem; first: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [confirm, setConfirm] = useState(false)
  const [note, setNote] = useState('')

  function go() {
    setNote('')
    setConfirm(false)
    start(async () => {
      const r = await deleteLeftoverFiles(it.bucket, [it.name])
      if (r.result !== 'deleted') setNote(MSG[r.result] ?? MSG.error)
      router.refresh()
    })
  }

  return (
    <div className="yrow" style={first ? { borderTop: 0 } : undefined}>
      <Thumb it={it} />
      <div className="ymain">
        <b style={{ overflowWrap: 'anywhere' }}>{it.name}</b>
        <div className="lbl">{it.reason}</div>
        <div className="lbl">{size(it.size_bytes)} · {age(it.created_at)}</div>
        {confirm ? <div className="lbl ynote">Delete this file? It cannot be undone.</div> : null}
        {note ? <div className="lbl ynote">{note}</div> : null}
      </div>
      <div className="yside">
        {confirm ? (
          <>
            <button className="ybtn" onClick={() => setConfirm(false)} disabled={pending}>Cancel</button>
            <button className="ybtn yprim" onClick={go} disabled={pending}>{pending ? 'Deleting...' : 'Yes, delete'}</button>
          </>
        ) : (
          <button className="ybtn" onClick={() => setConfirm(true)} disabled={pending}>{pending ? 'Deleting...' : 'Delete'}</button>
        )}
      </div>
    </div>
  )
}

function DeleteAll({ bucket, title, files, wrong }: { bucket: string; title: string; files: LeftoverItem[]; wrong: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const [note, setNote] = useState('')
  const needsTyping = wrong && files.length > 1
  const ready = !needsTyping || typed.trim() === bucket

  function go() {
    setNote('')
    start(async () => {
      const r = await deleteLeftoverFiles(bucket, files.map((f) => f.name), needsTyping ? typed.trim() : undefined)
      if (r.result === 'deleted') {
        setOpen(false)
        setTyped('')
        setNote(r.skipped ? `Deleted ${r.deleted}. ${r.skipped} were skipped (no longer on the list).` : `Deleted ${r.deleted}.`)
      } else setNote(MSG[r.result] ?? MSG.error)
      router.refresh()
    })
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '22px 0 10px' }}>
        <div className="sec" style={{ margin: 0 }}>{title}</div>
        {!open ? (
          <button className="ybtn" onClick={() => { setNote(''); setOpen(true) }} disabled={pending || files.length === 0}>Delete all ({files.length})</button>
        ) : null}
      </div>
      {open ? (
        <div className="card" style={{ marginBottom: 10 }}>
          <div className="lbl ynote">
            Delete all {files.length} files in {title}? It cannot be undone.
            {needsTyping ? ` Most files in this group look unused, which is unusual, so type ${bucket} to confirm.` : ''}
          </div>
          {needsTyping ? (
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={bucket}
              aria-label={`Type ${bucket} to confirm`}
              autoComplete="off"
              style={{ marginTop: 8, height: 38, padding: '0 12px', borderRadius: 10, border: '0.5px solid var(--border)', background: 'transparent', color: 'var(--text-primary)', fontSize: 15, fontFamily: 'inherit', width: '100%', maxWidth: 320 }}
            />
          ) : null}
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="ybtn" onClick={() => { setOpen(false); setTyped('') }} disabled={pending}>Cancel</button>
            <button className="ybtn yprim" onClick={go} disabled={pending || !ready}>{pending ? 'Deleting...' : `Yes, delete all ${files.length}`}</button>
          </div>
        </div>
      ) : null}
      {note ? <div className="lbl ynote" style={{ marginBottom: 10 }}>{note}</div> : null}
    </div>
  )
}


// Leftover Bunny videos (issue #41): empty video objects left behind by killed or cancelled uploads. Loaded when this page opens.
function BunnySection() {
  const [state, setState] = useState<'loading' | 'error' | 'ready'>('loading')
  const [items, setItems] = useState<BunnyLeftover[]>([])
  const [wrong, setWrong] = useState(false)
  const [pending, start] = useTransition()
  const [confirm, setConfirm] = useState<string | 'all' | null>(null)
  const [note, setNote] = useState('')

  async function load() {
    const r = await listBunnyLeftovers()
    if (!r.ok) { setState('error'); return }
    setItems(r.items)
    setWrong(r.looksWrong)
    setState('ready')
  }
  useEffect(() => { load() }, [])

  function go(guids: string[]) {
    setNote('')
    setConfirm(null)
    start(async () => {
      const r = await deleteBunnyLeftovers(guids)
      setNote(r.result === 'deleted' ? (r.skipped ? `Deleted ${r.deleted}. ${r.skipped} were skipped (no longer on the list).` : `Deleted ${r.deleted}.`) : BUNNY_MSG[r.result] ?? BUNNY_MSG.error)
      await load()
    })
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '22px 0 10px' }}>
        <div className="sec" style={{ margin: 0 }}>Bunny videos</div>
        {state === 'ready' && items.length > 0 && !wrong && confirm !== 'all' ? (
          <button className="ybtn" onClick={() => { setNote(''); setConfirm('all') }} disabled={pending}>Delete all ({items.length})</button>
        ) : null}
      </div>
      {confirm === 'all' ? (
        <div className="card" style={{ marginBottom: 10 }}>
          <div className="lbl ynote">Delete all {items.length} Bunny videos on this list? It cannot be undone.</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button className="ybtn" onClick={() => setConfirm(null)} disabled={pending}>Cancel</button>
            <button className="ybtn yprim" onClick={() => go(items.slice(0, 50).map((v) => v.guid))} disabled={pending}>{pending ? 'Deleting...' : `Yes, delete all ${Math.min(items.length, 50)}`}</button>
          </div>
        </div>
      ) : null}
      {note ? <div className="lbl ynote" style={{ marginBottom: 10 }}>{note}</div> : null}
      <div className="card">
        {state === 'loading' ? <Loading label="Checking Bunny..." /> : null}
        {state === 'error' ? <div className="lbl">Could not check Bunny right now. Nothing is shown and nothing can be deleted. Try again in a minute.</div> : null}
        {state === 'ready' && wrong ? <div className="lbl ynote">Many videos look unused ({items.length}), which is unusual, so Delete is off. Check Bunny by hand.</div> : null}
        {state === 'ready' && !wrong && items.length === 0 ? <div className="lbl">No leftover Bunny videos.</div> : null}
        {state === 'ready' && !wrong ? items.map((v, i) => (
          <div className="yrow" key={v.guid} style={i === 0 ? { borderTop: 0 } : undefined}>
            <div className="ymain">
              <b style={{ overflowWrap: 'anywhere' }}>{v.title || v.guid}</b>
              <div className="lbl">No post uses this video.</div>
              <div className="lbl">{size(v.size)} · {age(v.uploaded)}</div>
              {confirm === v.guid ? <div className="lbl ynote">Delete this video? It cannot be undone.</div> : null}
            </div>
            <div className="yside">
              {confirm === v.guid ? (
                <>
                  <button className="ybtn" onClick={() => setConfirm(null)} disabled={pending}>Cancel</button>
                  <button className="ybtn yprim" onClick={() => go([v.guid])} disabled={pending}>{pending ? 'Deleting...' : 'Yes, delete'}</button>
                </>
              ) : (
                <button className="ybtn" onClick={() => { setNote(''); setConfirm(v.guid) }} disabled={pending}>Delete</button>
              )}
            </div>
          </div>
        )) : null}
      </div>
    </div>
  )
}

export default function LeftoversPage({ c, items, onBack }: { c: Snapshot; items: LeftoverItem[]; onBack: () => void }) {
  const buckets = Array.from(new Set(items.map((i) => i.bucket)))
  return (
    <div>
      <button className="back" onClick={onBack}>← Back to Services</button>
      <div className={CARD_CLASS[c.level]} style={{ marginBottom: 14 }}>
        <div className="hd">
          <span className="ttl">
            {LOGOS.leftover_files ? <span className="lg">{LOGOS.leftover_files}</span> : null}
            <b>Leftover files</b>
          </span>
          <StatusPill level={c.level} />
        </div>
        <div className="big">{c.value}</div>
        <div className="lbl">Files in storage that nothing in the database points to any more. Files younger than 24 hours are never listed. Nothing is deleted unless you press a button and confirm. A deleted file cannot be brought back. The card above updates at the next check.</div>
      </div>
      {items.length === 0 ? (
        <div className="card"><div className="lbl">No leftover storage files.</div></div>
      ) : (
        buckets.map((b) => {
          const files = items.filter((i) => i.bucket === b)
          return (
            <div key={b}>
              <DeleteAll bucket={b} title={BUCKET[b] ?? b} files={files} wrong={looksWrong(c, b)} />
              <div className="card">
                {files.map((it, i) => <FileRow key={it.bucket + '/' + it.name} it={it} first={i === 0} />)}
              </div>
            </div>
          )
        })
      )}
      <BunnySection />
    </div>
  )
}
