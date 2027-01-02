'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { listDishes, loadNoDish, setLiveDish, type DishOption, type NoDishItem } from './actions'
import Loading from './Loading'

// Cuisines a NEW dish can have (same list as supabase/sql/admin_nodish.sql).
const DISH_CUISINES = ['Thai', 'Japanese', 'Korean', 'Chinese', 'Italian', 'French', 'Western', 'Indian', 'Middle Eastern', 'African', 'Soul Food', 'Fusion', 'Street food', 'Mexican', 'Vietnamese', 'Filipino', 'Mediterranean', 'Other']

const MSG: Record<string, string> = {
  not_found: 'That video was not found. Refresh the list.',
  not_dishless: 'That video already has a dish (or is not live any more), so nothing was changed.',
  invalid: 'A dish name needs 2 to 60 characters.',
  bad_cuisine: 'Pick a cuisine for the new dish.',
  error: 'Something went wrong. Nothing was changed.',
}

const PAGE = 25

function Row({ it, list, onSaved, first }: { it: NoDishItem; list: DishOption[]; onSaved: (added: boolean) => void; first: boolean }) {
  const [busy, start] = useTransition()
  const [term, setTerm] = useState('')
  const [cuisine, setCuisine] = useState('')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState('')
  const [adding, setAdding] = useState(false)
  const t = term.trim()
  const lower = t.toLowerCase()
  const matches = t.length < 1 ? [] : list.filter((d) => d.name.toLowerCase().includes(lower)).slice(0, 6)
  const exact = list.find((d) => d.name.toLowerCase() === lower)

  function save(dish: string, c?: string) {
    setNote('')
    setSaving(dish)
    start(async () => {
      const r = await setLiveDish(it.video_id, dish, c)
      if (r.result === 'set' || r.result === 'added') onSaved(r.result === 'added')
      else { setNote(MSG[r.result] || MSG.error); setSaving('') }
    })
  }

  return (
    <div className="yrow ndrow" style={first ? { borderTop: 0 } : undefined}>
      <a className="ndthumb" href={`https://youtu.be/${it.youtube_video_id}`} target="_blank" rel="noopener noreferrer" aria-label="Watch this video on YouTube">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`https://i.ytimg.com/vi/${it.youtube_video_id}/hqdefault.jpg`} alt="" loading="lazy" width={128} height={72} />
      </a>
      <div className="ymain">
        <b>{it.restaurant_name || '(no restaurant)'}</b>
        <div className="lbl">{it.title || '(no title)'}</div>
        <div className="lbl">{it.tags.length ? it.tags.join(', ') : 'no tags'}</div>
        <div className="dishpick">
          <div className="tagpick">
            <input
              type="text"
              value={term}
              onChange={(e) => { setTerm(e.target.value); setCuisine(''); setAdding(false) }}
              onKeyDown={(e) => { if (e.key === 'Enter' && exact && !busy) save(exact.name) }}
              placeholder="Type the dish the thumbnail shows: som tum, pizza..."
              aria-label="Dish name"
              maxLength={60}
              disabled={busy}
            />
            {matches.length > 0 ? (
              <ul className="mhits">
                {matches.map((d) => (
                  <li key={d.name} className="mhit">
                    <div className="mtext"><b>{d.name}</b><div className="lbl">{d.cuisine || 'no cuisine'}</div></div>
                    <button type="button" className="ybtn yprim" onClick={() => save(d.name)} disabled={busy}>{busy && saving === d.name ? 'Saving...' : 'Use'}</button>
                  </li>
                ))}
              </ul>
            ) : null}
            {t.length >= 2 && !exact && matches.length > 0 && !adding ? (
              <button type="button" className="ybtn" onClick={() => setAdding(true)} disabled={busy}>Not on the list? Add &quot;{t}&quot; as a new dish</button>
            ) : null}
            {t.length >= 2 && !exact && (matches.length === 0 || adding) ? (
              <>
                <div className="lbl">New dish &quot;{t}&quot;. Pick its cuisine, then add it:</div>
                <div className="tagchips">
                  {DISH_CUISINES.map((c) => (
                    <button key={c} type="button" className={'tagchip' + (cuisine === c ? ' on' : '')} onClick={() => setCuisine(c)} disabled={busy}>{c}</button>
                  ))}
                </div>
                <button type="button" className="ybtn yprim" onClick={() => save(t, cuisine)} disabled={busy || !cuisine}>{busy && saving === t ? 'Saving...' : 'Add dish and use it'}</button>
              </>
            ) : null}
          </div>
        </div>
        {note ? <div className="lbl ynote">{note}</div> : null}
      </div>
    </div>
  )
}

// "No dish" section of the Review tab: live YouTube videos with no dish yet. Saving a dish removes the row from the list.
export default function NoDishPanel() {
  const [rows, setRows] = useState<NoDishItem[]>([])
  const [total, setTotal] = useState(0)
  const [limit, setLimit] = useState(PAGE)
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)
  const [dishes, setDishes] = useState<DishOption[]>([])

  const reload = useCallback(async (n: number) => {
    const out = await loadNoDish(n)
    setRows(out.rows)
    setTotal(out.total)
    setProblem(out.problem)
    setReady(true)
  }, [])

  useEffect(() => { reload(limit) }, [reload, limit])
  useEffect(() => { listDishes().then(setDishes) }, [])

  function saved(added: boolean) {
    if (added) listDishes().then(setDishes)
    reload(limit)
  }

  if (!ready) return <Loading label="Loading the videos with no dish..." />
  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="hd"><span className="ttl"><b>Videos with no dish</b></span></div>
        <div className="big">{problem ? 'Could not load' : total === 0 ? 'None left' : `${total} left`}</div>
        <div className="lbl">
          Live YouTube videos that have no dish yet. Tag the dish the thumbnail shows first, using a dish from the list (or add a new one with its cuisine). If the thumbnail shows no dish (a storefront, a person, a drink), leave the video as it is.
        </div>
        <div className="lbl">A dish is only added here, never changed. Once you save one, the video leaves this list.</div>
        {problem ? <div className="lbl ynote">{problem}</div> : null}
      </div>
      {rows.length > 0 ? (
        <div className="card">
          {rows.map((it, i) => <Row key={it.video_id} it={it} list={dishes} onSaved={saved} first={i === 0} />)}
          {total > rows.length ? (
            <div style={{ paddingTop: 12 }}>
              <button type="button" className="ybtn" onClick={() => setLimit((l) => l + PAGE)}>Show {Math.min(PAGE, total - rows.length)} more</button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
