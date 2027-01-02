'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { addPlaceAndMove, findGooglePlaces, listDishes, movePendingVideo, reviewPending, searchRestaurants, setPendingDish, setRestaurantTags, type DishOption, type PlaceHit, type RestaurantHit } from './actions'

// One row from the database function admin_pending_list (supabase/sql/admin_pending_videos.sql).
export type PendingItem = {
  video_id: string
  youtube_video_id: string
  title: string | null
  restaurant_id: string | null
  restaurant_name: string | null
  restaurant_status: string | null
  tags: string[]
  address: string | null
  place_id: string | null
  channel: string | null
  duration: number | null
  views: number | null
  live_videos: number
  flags: string[]
  note: string | null
  saved_at: string
  dish_name: string | null
}

const MSG: Record<string, string> = {
  not_found: 'That video was not found.',
  not_pending: 'That video is not waiting any more, so nothing was changed.',
  no_restaurant: 'This video has no restaurant yet, so it cannot be approved.',
  restaurant_closed: 'This restaurant is marked closed, so the video cannot go live.',
  no_tags: 'The restaurant has no cuisine tags. Tag it first, then approve.',
  already_tagged: 'This restaurant already has tags. Refresh the page.',
  invalid: 'Pick 1 to 5 tags from the list. (A dish name needs 2 to 60 characters.)',
  bad_cuisine: 'Pick a cuisine for the new dish.',
  restaurant_not_found: 'That restaurant was not found. Search again.',
  same_restaurant: 'The video is already on that restaurant.',
  no_key: 'Google search is not set up yet: GOOGLE_PLACES_API_KEY is missing on Vercel.',
  none: 'Google found nothing. Try the fuller name, or paste the Google Maps link.',
  no_name: 'That link has no place name. Type the restaurant name instead.',
  place_not_found: 'Google could not give the details of that place. Search again.',
  error: 'Something went wrong. Nothing was changed.',
}

// The approved cuisine tags (same list as the app and supabase/sql/admin_restaurant_tags.sql).
const CUISINES = ['Thai', 'Japanese', 'Korean', 'Chinese', 'Italian', 'French', 'Western', 'Indian', 'Middle Eastern', 'African', 'Soul Food', 'Fusion', 'Street food', 'Buffet', 'Mexican', 'Vietnamese', 'Filipino', 'Mediterranean', 'Cafe', 'Michelin', 'Fine dining', 'Other']

// The seed script's warning flags, in plain words (chips show these, not the code words).
const FLAG_WORDS: Record<string, string> = {
  LIST: 'Looks like a list video (many places)',
  TOUR: 'Looks like a food tour',
  RECIPE: 'Looks like a recipe',
  COOKING: 'Looks like a cooking video',
  MUKBANG: 'Looks like a mukbang',
  VLOG: 'Looks like a vlog',
  'OWN-CHANNEL': "The restaurant's own channel",
  BRANCH: 'A chain: check it is the right branch',
  'NAME-ONLY': 'Place found by name only',
  FAR: 'Far from Bangkok (over 80 km)',
  'MAP-MISMATCH': 'The Maps link points to a different place: check it',
}

// Short names for the filter buttons (the row chips keep the longer wording above).
const FLAG_SHORT: Record<string, string> = {
  LIST: 'List', TOUR: 'Tour', RECIPE: 'Recipe', COOKING: 'Cooking', MUKBANG: 'Mukbang', VLOG: 'Vlog',
  'OWN-CHANNEL': 'Own channel', BRANCH: 'Chain / branch', 'NAME-ONLY': 'Name only', FAR: 'Far from Bangkok', 'MAP-MISMATCH': 'Map mismatch',
}

function length(sec: number | null): string {
  if (!sec || sec < 0) return 'length unknown'
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
}

// Cuisines a NEW dish can have (same list as supabase/sql/admin_pending_dish.sql).
const DISH_CUISINES = ['Thai', 'Japanese', 'Korean', 'Chinese', 'Italian', 'French', 'Western', 'Indian', 'Middle Eastern', 'African', 'Soul Food', 'Fusion', 'Street food', 'Mexican', 'Vietnamese', 'Filipino', 'Mediterranean', 'Other']

// The dish list loads once, the first time any Dish box is used.
let dishCache: DishOption[] | null = null

// The seed script writes "Dish idea: X (why): check." in the note when it was not sure: offer X as one tap.
function dishIdea(note: string | null): string | null {
  const m = /Dish idea: (.+?) \(/.exec(note || '')
  return m ? m[1] : null
}

function DishField({ it, onNote }: { it: PendingItem; onNote: (m: string) => void }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [open, setOpen] = useState(false)
  const [term, setTerm] = useState('')
  const [list, setList] = useState<DishOption[]>(dishCache ?? [])
  const [cuisine, setCuisine] = useState('')
  const idea = dishIdea(it.note)

  useEffect(() => {
    if (!open || dishCache) return
    let stale = false
    listDishes().then((d) => { dishCache = d; if (!stale) setList(d) })
    return () => { stale = true }
  }, [open])

  const t = term.trim()
  const lower = t.toLowerCase()
  const matches = t.length < 1 ? [] : list.filter((d) => d.name.toLowerCase().includes(lower)).slice(0, 6)
  const exact = list.find((d) => d.name.toLowerCase() === lower)

  function save(dish: string, c?: string) {
    onNote('')
    start(async () => {
      const r = await setPendingDish(it.video_id, dish, c)
      if (r.result === 'set' || r.result === 'added' || r.result === 'cleared') {
        if (r.result === 'added') dishCache = null // the list grew: reload it next time
        setOpen(false); setTerm(''); setCuisine('')
      } else {
        onNote(MSG[r.result] || MSG.error)
      }
      router.refresh()
    })
  }

  return (
    <div className="dishpick">
      <div className="lbl">
        Dish: <b>{it.dish_name || 'none yet'}</b>
        {!it.dish_name && idea ? <> · idea: <button type="button" className="ybtn" onClick={() => save(idea)} disabled={busy}>Use {idea}</button></> : null}
        {' '}<button type="button" className="ybtn" onClick={() => { setOpen((o) => !o); setTerm(''); setCuisine('') }} disabled={busy}>{open ? 'Close' : it.dish_name ? 'Change' : 'Set dish'}</button>
        {it.dish_name ? <> <button type="button" className="ybtn" onClick={() => save('')} disabled={busy}>Clear</button></> : null}
      </div>
      {open ? (
        <div className="tagpick">
          <input type="text" value={term} onChange={(e) => { setTerm(e.target.value); setCuisine('') }} placeholder="Type the dish: som tum, pizza, hot pot..." aria-label="Dish name" maxLength={60} autoFocus />
          {matches.length > 0 ? (
            <ul className="mhits">
              {matches.map((d) => (
                <li key={d.name} className="mhit">
                  <div className="mtext"><b>{d.name}</b><div className="lbl">{d.cuisine || 'no cuisine'}</div></div>
                  <button type="button" className="ybtn yprim" onClick={() => save(d.name)} disabled={busy}>Use</button>
                </li>
              ))}
            </ul>
          ) : null}
          {t.length >= 2 && !exact ? (
            <>
              <div className="lbl">Not on the list? Add "{t}" as a new dish. Pick its cuisine:</div>
              <div className="tagchips">
                {DISH_CUISINES.map((c) => (
                  <button key={c} type="button" className={'tagchip' + (cuisine === c ? ' on' : '')} onClick={() => setCuisine(c)} disabled={busy}>{c}</button>
                ))}
              </div>
              <button type="button" className="ybtn yprim" onClick={() => save(t, cuisine)} disabled={busy || !cuisine}>{busy ? 'Saving...' : 'Add dish and use it'}</button>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function Row({ it, first }: { it: PendingItem; first: boolean }) {
  const router = useRouter()
  const [busy, start] = useTransition()
  const [doing, setDoing] = useState<'approve' | 'hide' | null>(null)
  const [note, setNote] = useState('')
  const noTags = it.tags.length === 0
  const [picked, setPicked] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  // "Wrong place?": search the restaurants we already have and move this video to the one picked.
  const [moving, setMoving] = useState(false)
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<RestaurantHit[] | null>(null)
  const [searching, setSearching] = useState(false)
  // Part 2: a place that is not in the app yet. Search Google by name or Maps link, pick one, pick tags, create and move.
  const [gq, setGq] = useState('')
  const [gHits, setGHits] = useState<PlaceHit[] | null>(null)
  const [gBusy, setGBusy] = useState(false)
  const [gPick, setGPick] = useState<PlaceHit | null>(null)
  const [gTags, setGTags] = useState<string[]>([])
  const [gName, setGName] = useState('')
  // Approve is greyed out when it could only fail; the reason is written on the row.
  const cannotApprove = !it.restaurant_id
    ? 'No restaurant yet, so it cannot be approved'
    : it.restaurant_status === 'closed'
      ? 'This restaurant is marked closed, so the video cannot go live'
      : noTags
        ? 'No cuisine tags yet: tag the restaurant before approving'
        : ''
  const maps = it.place_id
    ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(it.place_id)}`
    : it.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(it.address)}`
      : null

  function go(approve: boolean) {
    setNote('')
    setDoing(approve ? 'approve' : 'hide')
    start(async () => {
      const r = await reviewPending(it.video_id, approve)
      if (MSG[r.result]) setNote(MSG[r.result])
      router.refresh()
    })
  }

  useEffect(() => {
    if (!moving) return
    const t = term.trim()
    if (t.length < 2) { setHits(null); setSearching(false); return }
    setSearching(true)
    let stale = false
    const timer = setTimeout(async () => {
      const r = await searchRestaurants(t)
      if (stale) return
      setSearching(false)
      if (r.result === 'ok') { setHits(r.hits); setNote('') } else { setHits(null); setNote(MSG.error) }
    }, 350)
    return () => { stale = true; clearTimeout(timer) }
  }, [term, moving])

  function moveTo(h: RestaurantHit) {
    setNote('')
    start(async () => {
      const r = await movePendingVideo(it.video_id, h.restaurant_id)
      if (r.result === 'moved') {
        setMoving(false); setTerm(''); setHits(null)
      } else if (MSG[r.result]) {
        setNote(MSG[r.result])
      }
      router.refresh()
    })
  }

  async function googleSearch() {
    const q = gq.trim()
    if (q.length < 2) return
    setNote('')
    setGPick(null)
    setGTags([])
    setGBusy(true)
    const r = await findGooglePlaces(q)
    setGBusy(false)
    if (r.result === 'ok') setGHits(r.hits)
    else { setGHits(null); setNote(MSG[r.result] || MSG.error) }
  }

  function addPlace(h: PlaceHit, tags: string[], name?: string) {
    setNote('')
    start(async () => {
      const r = await addPlaceAndMove(it.video_id, h.placeId, tags, name)
      if (r.result === 'created_and_moved' || r.result === 'moved_existing') {
        setMoving(false); setTerm(''); setHits(null); setGq(''); setGHits(null); setGPick(null); setGTags([]); setGName('')
      } else {
        setNote(MSG[r.result] || MSG.error)
      }
      router.refresh()
    })
  }

  function toggleGTag(t: string) {
    setGTags((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= 5 ? cur : [...cur, t]))
  }

  function toggle(t: string) {
    setPicked((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length >= 5 ? cur : [...cur, t]))
  }
  function saveTags() {
    if (!it.restaurant_id) return
    setNote('')
    setSaving(true)
    start(async () => {
      const r = await setRestaurantTags(it.restaurant_id as string, picked)
      if (MSG[r.result]) setNote(MSG[r.result])
      setSaving(false)
      router.refresh()
    })
  }

  return (
    <div className="yrow prow" style={first ? { borderTop: 0 } : undefined}>
      <div className="ymain">
        <b>{it.restaurant_name || '(no restaurant)'}</b>
        <div className="lbl">{it.title || '(no title)'}</div>
        {it.flags.length > 0 ? (
          <div className="pflags" aria-label="Warnings">
            {it.flags.map((f) => <span className="pflag" key={f}>{FLAG_WORDS[f] || f}</span>)}
          </div>
        ) : null}
        <ul className="ylist">
          {cannotApprove ? <li className="ynote">{cannotApprove}</li> : null}
          <li>{noTags ? 'Tags: none' : `Tags: ${it.tags.join(', ')}`}</li>
          <li>
            {it.address || '(no address)'}
            {maps ? <> · <a className="plink" href={maps} target="_blank" rel="noopener noreferrer">Open in Maps</a></> : null}
          </li>
          <li>{it.channel || '(unknown channel)'} · {length(it.duration)} · {(it.views ?? 0).toLocaleString('en-US')} views</li>
          <li>The restaurant already has {it.live_videos} live video{it.live_videos === 1 ? '' : 's'}</li>
          {it.note ? <li>{it.note}</li> : null}
        </ul>
        <DishField it={it} onNote={setNote} />
        {noTags && it.restaurant_id && it.restaurant_status !== 'closed' ? (
          <div className="tagpick">
            <div className="lbl">Tag {it.restaurant_name || 'this restaurant'} (pick up to 5), then approve:</div>
            <div className="tagchips">
              {CUISINES.map((t) => (
                <button key={t} type="button" className={'tagchip' + (picked.includes(t) ? ' on' : '')} onClick={() => toggle(t)} disabled={busy}>{t}</button>
              ))}
            </div>
            <button className="ybtn" onClick={saveTags} disabled={busy || picked.length === 0}>{saving ? 'Saving...' : 'Save tags'}</button>
          </div>
        ) : null}
        {moving ? (
          <div className="mover">
            <div className="lbl">Which restaurant is this video really about? Type part of its name:</div>
            <input
              type="text"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              placeholder="For example: nong geng central world"
              aria-label="Search our restaurants"
              autoFocus
            />
            {searching ? <div className="lbl">Searching...</div> : null}
            {hits && hits.length === 0 && !searching ? (
              <div className="lbl">No restaurant with all of those words. It may not be in the app yet.</div>
            ) : null}
            {hits && hits.length > 0 ? (
              <ul className="mhits">
                {hits.map((h) => (
                  <li key={h.restaurant_id} className="mhit">
                    <div className="mtext">
                      <b>{h.name}</b>
                      <div className="lbl">
                        {h.status !== 'active' ? `${h.status.replace('_', ' ')} · ` : ''}
                        {h.tags.length ? h.tags.join(', ') : 'no tags'} · {h.live_videos} live video{h.live_videos === 1 ? '' : 's'}
                      </div>
                      <div className="lbl">{h.address || '(no address)'}</div>
                    </div>
                    <button type="button" className="ybtn yprim" onClick={() => moveTo(h)} disabled={busy || h.status === 'closed' || h.restaurant_id === it.restaurant_id}>
                      {h.restaurant_id === it.restaurant_id ? 'Current' : 'Move here'}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <div className="lbl" style={{ marginTop: 8 }}>Not in the app yet? Search Google by name, or paste a Google Maps link:</div>
            <div className="msearch">
              <input
                type="text"
                value={gq}
                onChange={(e) => setGq(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') googleSearch() }}
                placeholder="Name, or https://maps.app.goo.gl/..."
                aria-label="Search Google Maps"
              />
              <button type="button" className="ybtn" onClick={googleSearch} disabled={busy || gBusy || gq.trim().length < 2}>{gBusy ? 'Searching...' : 'Search Google'}</button>
            </div>
            {gHits && gHits.length > 0 && !gPick ? (
              <ul className="mhits">
                {gHits.map((h) => (
                  <li key={h.placeId} className="mhit">
                    <div className="mtext">
                      <b>{h.name}</b>
                      <div className="lbl">{h.address}</div>
                      {h.existing ? <div className="lbl ynote">Already in the app as {h.existing.name}{h.existing.status === 'closed' ? ' (closed)' : ''}</div> : null}
                    </div>
                    {h.existing ? (
                      <button type="button" className="ybtn yprim" onClick={() => addPlace(h, [])} disabled={busy || h.existing.status === 'closed'}>Move here</button>
                    ) : (
                      <button type="button" className="ybtn" onClick={() => { setGPick(h); setGTags([]); setGName(h.name) }} disabled={busy}>This one</button>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
            {gPick ? (
              <div className="tagpick">
                <div className="lbl">Google lists it as <b>{gPick.name}</b><br />{gPick.address}</div>
                <div className="lbl">Name in the app (change it if Google's name is wrong, for example only the venue):</div>
                <input
                  type="text"
                  value={gName}
                  onChange={(e) => setGName(e.target.value)}
                  maxLength={120}
                  aria-label="Restaurant name in the app"
                />
                <div className="lbl">Pick its cuisine (1 to 5). It is created in the app and this video moves to it:</div>
                <div className="tagchips">
                  {CUISINES.map((t) => (
                    <button key={t} type="button" className={'tagchip' + (gTags.includes(t) ? ' on' : '')} onClick={() => toggleGTag(t)} disabled={busy}>{t}</button>
                  ))}
                </div>
                <div className="yside">
                  <button type="button" className="ybtn" onClick={() => { setGPick(null); setGTags([]); setGName('') }} disabled={busy}>Back</button>
                  <button type="button" className="ybtn yprim" onClick={() => addPlace(gPick, gTags, gName)} disabled={busy || gTags.length === 0 || gName.trim().length === 0}>{busy ? 'Creating...' : 'Create and move'}</button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
        {note ? <div className="lbl ynote">{note}</div> : null}
      </div>
      <div className="yside">
        <a className="ybtn" href={`https://youtu.be/${it.youtube_video_id}`} target="_blank" rel="noopener noreferrer">Watch</a>
        <button className="ybtn" onClick={() => { setMoving((m) => !m); setNote('') }} disabled={busy}>{moving ? 'Close' : 'Wrong place?'}</button>
        <button className="ybtn" onClick={() => go(false)} disabled={busy}>{busy && doing === 'hide' ? 'Hiding...' : 'Hide'}</button>
        <button className="ybtn yprim" onClick={() => go(true)} disabled={busy || !!cannotApprove}>{busy && doing === 'approve' ? 'Approving...' : 'Approve'}</button>
      </div>
    </div>
  )
}

export default function PendingPage({ items }: { items: PendingItem[] }) {
  // 'all' | 'clean' (no warnings) | a flag code. Filtering only changes what is shown; nothing is changed in the database.
  const [filter, setFilter] = useState<string>('all')
  const flagCounts = new Map<string, number>()
  for (const it of items) for (const f of it.flags) flagCounts.set(f, (flagCounts.get(f) ?? 0) + 1)
  const clean = items.filter((it) => it.flags.length === 0).length
  // If the chosen filter has nothing left (everything in it was reviewed), fall back to showing all.
  const active = filter === 'all' || (filter === 'clean' && clean > 0) || flagCounts.has(filter) ? filter : 'all'
  const shown = active === 'all' ? items : active === 'clean' ? items.filter((it) => it.flags.length === 0) : items.filter((it) => it.flags.includes(active))
  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="hd"><span className="ttl"><b>Pending videos</b></span></div>
        <div className="big">{items.length === 0 ? 'None waiting' : `${items.length} waiting`}</div>
        <div className="lbl">
          Videos from the seed script wait here until you have watched them. Approve puts a video in the feed. Hide keeps it out of the app, and the seed will not bring it back.
        </div>
        <div className="lbl">
          The boxed warnings come from the seed script. They are never a reason to hide a video on their own: watch it, then decide.
        </div>
        {items.length > 0 ? (
          <div className="tagchips" style={{ marginTop: 10 }} aria-label="Filter the list">
            <button type="button" className={'tagchip' + (active === 'all' ? ' on' : '')} onClick={() => setFilter('all')}>All ({items.length})</button>
            <button type="button" className={'tagchip' + (active === 'clean' ? ' on' : '')} onClick={() => setFilter('clean')}>No warnings ({clean})</button>
            {[...flagCounts.entries()].sort((a, b) => b[1] - a[1]).map(([f, n]) => (
              <button key={f} type="button" className={'tagchip' + (active === f ? ' on' : '')} onClick={() => setFilter(f)}>{FLAG_SHORT[f] || f} ({n})</button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="card">
        {items.length === 0 ? (
          <div className="lbl">Nothing waiting. New videos appear here after a seed run.</div>
        ) : (
          shown.map((it, i) => <Row key={it.video_id} it={it} first={i === 0} />)
        )}
      </div>
    </div>
  )
}
