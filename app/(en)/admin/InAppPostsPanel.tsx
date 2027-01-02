'use client'

import { useCallback, useEffect, useState, useTransition } from 'react'
import { editInAppPost, listDishes, loadInAppPosts, type DishOption, type InAppPatch, type InAppPost } from './actions'
import Loading from './Loading'

const PAGE = 25
const STATUS_WORDS: Record<string, string> = { active: 'Live', pending: 'Still processing', flagged: 'Flagged' }

// Same lists as supabase/sql/admin_edit_inapp_post.sql and the app (lib/cuisineChips.ts, lib/foodTags.ts). Change them together.
const CUISINES = ['Thai', 'Japanese', 'Korean', 'Chinese', 'Italian', 'French', 'Western', 'Indian', 'Vietnamese', 'Mexican', 'Middle Eastern', 'Mediterranean', 'Filipino', 'African', 'Soul Food', 'Fusion', 'Street food', 'Buffet', 'Cafe', 'Other']
const PROTEINS = ['Pork', 'Chicken', 'Beef', 'Fish', 'Seafood']
const DIETS = ['Vegetarian', 'Vegan', 'Healthy']
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Dessert']
// Cuisines a NEW dish can have (same list as supabase/sql/admin_nodish.sql).
const DISH_CUISINES = ['Thai', 'Japanese', 'Korean', 'Chinese', 'Italian', 'French', 'Western', 'Indian', 'Middle Eastern', 'African', 'Soul Food', 'Fusion', 'Street food', 'Mexican', 'Vietnamese', 'Filipino', 'Mediterranean', 'Other']

const MSG: Record<string, string> = {
  not_found: 'That post was not found. Refresh the list.',
  not_allowed: 'That post cannot be edited (it is not an in-app post, or it was removed).',
  invalid: 'A dish name needs 2 to 60 characters.',
  too_long: 'The caption is longer than 500 characters.',
  invalid_tags: 'One of the tags is not on the approved list.',
  bad_cuisine: 'Pick a cuisine for the new dish.',
  no_change: 'Nothing was different, so nothing was changed.',
  error: 'Something went wrong. Nothing was changed. Has supabase/sql/admin_edit_inapp_post.sql been run?',
}

const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((t) => b.includes(t))

function tagLine(label: string, tags: string[]) {
  return `${label}: ${tags.length ? tags.join(', ') : 'none'}`
}

function when(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function TagGroup({ label, all, value, onChange, disabled }: { label: string; all: string[]; value: string[]; onChange: (v: string[]) => void; disabled: boolean }) {
  return (
    <div>
      <div className="lbl">{label}</div>
      <div className="tagchips">
        {all.map((t) => {
          const on = value.includes(t)
          return (
            <button key={t} type="button" className={'tagchip' + (on ? ' on' : '')} aria-pressed={on} disabled={disabled}
              onClick={() => onChange(on ? value.filter((x) => x !== t) : [...value, t])}>{t}</button>
          )
        })}
      </div>
    </div>
  )
}

function Editor({ it, list, onDone, onCancel }: { it: InAppPost; list: DishOption[]; onDone: (addedDish: boolean) => void; onCancel: () => void }) {
  const [busy, start] = useTransition()
  const [note, setNote] = useState('')
  const [term, setTerm] = useState('')
  const [dish, setDish] = useState<string | null>(null) // the dish picked or typed, null = keep the current one
  const [dishCuisine, setDishCuisine] = useState('')
  const [caption, setCaption] = useState(it.caption || '')
  const [cuisine, setCuisine] = useState<string[]>(it.cuisine_tags)
  const [protein, setProtein] = useState<string[]>(it.protein_tags)
  const [diet, setDiet] = useState<string[]>(it.diet_tags)
  const [meal, setMeal] = useState<string[]>(it.meal_tags)

  const t = term.trim()
  const lower = t.toLowerCase()
  const matches = t.length < 1 ? [] : list.filter((d) => d.name.toLowerCase().includes(lower)).slice(0, 6)
  const exact = list.find((d) => d.name.toLowerCase() === lower)
  const isNew = dish !== null && !list.some((d) => d.name.toLowerCase() === dish.toLowerCase())

  const patch: InAppPatch = {}
  if (dish !== null && dish.toLowerCase() !== (it.dish_name || '').toLowerCase()) {
    patch.dish = dish
    if (isNew) patch.dish_cuisine = dishCuisine
  }
  if (caption.trim() !== (it.caption || '').trim()) patch.caption = caption
  if (!sameSet(cuisine, it.cuisine_tags)) patch.cuisine_tags = cuisine
  if (!sameSet(protein, it.protein_tags)) patch.protein_tags = protein
  if (!sameSet(diet, it.diet_tags)) patch.diet_tags = diet
  if (!sameSet(meal, it.meal_tags)) patch.meal_tags = meal
  const changed = Object.keys(patch).length > 0
  const needsCuisine = isNew && patch.dish !== undefined && !dishCuisine
  const tooLong = caption.length > 500

  function save() {
    setNote('')
    start(async () => {
      const r = await editInAppPost(it.video_id, patch)
      if (r.result === 'ok') onDone(isNew && patch.dish !== undefined)
      else setNote(MSG[r.result] || MSG.error)
    })
  }

  return (
    <div className="ipedit">
      <div className="dishpick">
        <div className="lbl">Dish{dish !== null ? `: will become "${dish}"` : ` (now "${it.dish_name || 'none'}")`}</div>
        <div className="tagpick">
          <input type="text" value={term} onChange={(e) => { setTerm(e.target.value); setDish(null); setDishCuisine('') }}
            placeholder="Type the right dish: chicken noodle, som tum..." aria-label="Dish name" maxLength={60} disabled={busy} />
          {matches.length > 0 ? (
            <ul className="mhits">
              {matches.map((d) => (
                <li key={d.name} className="mhit">
                  <div className="mtext"><b>{d.name}</b><div className="lbl">{d.cuisine || 'no cuisine'}</div></div>
                  <button type="button" className="ybtn yprim" onClick={() => { setDish(d.name); setTerm(d.name) }} disabled={busy}>Use</button>
                </li>
              ))}
            </ul>
          ) : null}
          {t.length >= 2 && !exact && dish === null ? (
            <button type="button" className="ybtn" onClick={() => setDish(t)} disabled={busy}>Not on the list? Use &quot;{t}&quot; as a new dish</button>
          ) : null}
          {isNew ? (
            <>
              <div className="lbl">New dish &quot;{dish}&quot;. Pick its cuisine:</div>
              <div className="tagchips">
                {DISH_CUISINES.map((c) => (
                  <button key={c} type="button" className={'tagchip' + (dishCuisine === c ? ' on' : '')} onClick={() => setDishCuisine(c)} disabled={busy}>{c}</button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </div>
      <div>
        <div className="lbl">Caption ({caption.length}/500)</div>
        <div className="tagpick">
          <textarea value={caption} onChange={(e) => setCaption(e.target.value)} aria-label="Caption" disabled={busy} />
        </div>
        {tooLong ? <div className="lbl ynote">The caption is longer than 500 characters.</div> : null}
      </div>
      <TagGroup label="Cuisine" all={CUISINES} value={cuisine} onChange={setCuisine} disabled={busy} />
      <TagGroup label="Protein" all={PROTEINS} value={protein} onChange={setProtein} disabled={busy} />
      <TagGroup label="Diet" all={DIETS} value={diet} onChange={setDiet} disabled={busy} />
      <TagGroup label="Meal" all={MEALS} value={meal} onChange={setMeal} disabled={busy} />
      <div className="lbl">The restaurant stays as it is. The poster is not told. Every change is saved with its old value so it can be restored.</div>
      {needsCuisine ? <div className="lbl ynote">Pick a cuisine for the new dish to save.</div> : null}
      {note ? <div className="lbl ynote">{note}</div> : null}
      <div className="ipactions">
        <button type="button" className="ybtn yprim" onClick={save} disabled={busy || !changed || needsCuisine || tooLong}>{busy ? 'Saving...' : 'Save changes'}</button>
        <button type="button" className="ybtn" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </div>
  )
}

// "In-app posts" section of the Review tab (issue #111): posts made inside SporkIt, newest first. Edit the dish, caption and tags.
export default function InAppPostsPanel() {
  const [rows, setRows] = useState<InAppPost[]>([])
  const [total, setTotal] = useState(0)
  const [limit, setLimit] = useState(PAGE)
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)
  const [dishes, setDishes] = useState<DishOption[]>([])
  const [editing, setEditing] = useState('')
  const [saved, setSaved] = useState('')

  const reload = useCallback(async (n: number) => {
    const out = await loadInAppPosts(n)
    setRows(out.rows)
    setTotal(out.total)
    setProblem(out.problem)
    setReady(true)
  }, [])

  useEffect(() => { reload(limit) }, [reload, limit])
  useEffect(() => { listDishes().then(setDishes) }, [])

  function done(id: string, addedDish: boolean) {
    setEditing('')
    setSaved(id)
    if (addedDish) listDishes().then(setDishes)
    reload(limit)
  }

  if (!ready) return <Loading label="Loading the in-app posts..." />
  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="hd"><span className="ttl"><b>In-app posts</b></span></div>
        <div className="big">{problem ? 'Could not load' : total === 0 ? 'None yet' : `${total} posts`}</div>
        <div className="lbl">Posts made inside SporkIt, newest first. Tap Edit to fix the dish, caption or tags. The restaurant cannot be changed here.</div>
        {problem ? <div className="lbl ynote">{problem}</div> : null}
      </div>
      {rows.length > 0 ? (
        <div className="card">
          {rows.map((it, i) => (
            <div key={it.video_id} className="yrow ndrow" style={i === 0 ? { borderTop: 0 } : undefined}>
              <a className="ndthumb" href={`https://sporkitapp.com/video/${it.video_id}`} target="_blank" rel="noopener noreferrer" aria-label="Open this post">
                {it.thumbnail_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={it.thumbnail_url} alt="" loading="lazy" width={128} height={72} />
                ) : null}
              </a>
              <div className="ymain">
                <b>{it.dish_name || '(no dish)'}</b>
                <div className="lbl">{it.restaurant_name || '(no restaurant)'}</div>
                <div className="lbl">@{it.poster_username || 'unknown'} · {when(it.created_at)} · {STATUS_WORDS[it.status] || it.status}</div>
                {editing === it.video_id ? (
                  <Editor it={it} list={dishes} onDone={(a) => done(it.video_id, a)} onCancel={() => setEditing('')} />
                ) : (
                  <>
                    <div className="lbl">{it.caption ? `Caption: ${it.caption}` : 'Caption: none'}</div>
                    <div className="lbl">{tagLine('Cuisine', it.cuisine_tags)}</div>
                    <div className="lbl">{tagLine('Protein', it.protein_tags)} · {tagLine('Diet', it.diet_tags)} · {tagLine('Meal', it.meal_tags)}</div>
                    {saved === it.video_id ? <div className="lbl ynote">Saved.</div> : null}
                    <div style={{ marginTop: 8 }}>
                      <button type="button" className="ybtn" onClick={() => { setSaved(''); setEditing(it.video_id) }}>Edit</button>
                    </div>
                  </>
                )}
              </div>
            </div>
          ))}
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
