'use client'

import { StatusPill, LOGOS, CARD_CLASS, type Snapshot } from './status'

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
        <div className="lbl">Files in storage that nothing in the database points to any more. Files younger than 24 hours are never listed. This page only reports; nothing is deleted from here yet.</div>
      </div>
      {items.length === 0 ? (
        <div className="card"><div className="lbl">No leftover files.</div></div>
      ) : (
        buckets.map((b) => (
          <div key={b}>
            <div className="sec">{BUCKET[b] ?? b}</div>
            <div className="card">
              {items.filter((i) => i.bucket === b).map((it, i) => (
                <div className="yrow" key={it.bucket + '/' + it.name} style={i === 0 ? { borderTop: 0 } : undefined}>
                  <div className="ymain">
                    <b style={{ overflowWrap: 'anywhere' }}>{it.name}</b>
                    <div className="lbl">{it.reason}</div>
                    <div className="lbl">{size(it.size_bytes)} · {age(it.created_at)}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  )
}
