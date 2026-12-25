'use client'

import { useCallback, useEffect, useState } from 'react'
import { loadInAppPosts, type InAppPost } from './actions'

const PAGE = 25
const STATUS_WORDS: Record<string, string> = { active: 'Live', pending: 'Still processing', flagged: 'Flagged' }

function tagLine(label: string, tags: string[]) {
  return `${label}: ${tags.length ? tags.join(', ') : 'none'}`
}

function when(iso: string) {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-GB', { timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

// "In-app posts" section of the Review tab (issue #111, step 1): posts made inside SporkIt, newest first. View only for now.
export default function InAppPostsPanel() {
  const [rows, setRows] = useState<InAppPost[]>([])
  const [total, setTotal] = useState(0)
  const [limit, setLimit] = useState(PAGE)
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)

  const reload = useCallback(async (n: number) => {
    const out = await loadInAppPosts(n)
    setRows(out.rows)
    setTotal(out.total)
    setProblem(out.problem)
    setReady(true)
  }, [])

  useEffect(() => { reload(limit) }, [reload, limit])

  if (!ready) return <div className="sum-l">Loading the in-app posts...</div>
  return (
    <div>
      <div className="card" style={{ marginBottom: 14 }}>
        <div className="hd"><span className="ttl"><b>In-app posts</b></span></div>
        <div className="big">{problem ? 'Could not load' : total === 0 ? 'None yet' : `${total} posts`}</div>
        <div className="lbl">Posts made inside SporkIt, newest first. This page only shows them for now. Editing comes in the next step.</div>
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
                <div className="lbl">{it.caption ? `Caption: ${it.caption}` : 'Caption: none'}</div>
                <div className="lbl">{tagLine('Cuisine', it.cuisine_tags)}</div>
                <div className="lbl">{tagLine('Protein', it.protein_tags)} · {tagLine('Diet', it.diet_tags)} · {tagLine('Meal', it.meal_tags)}</div>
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
