'use client'

import { useCallback, useEffect, useState } from 'react'
import { loadTranslations } from './actions'
import TranslationsPage, { type TranslationRow } from './translations/TranslationsPage'

// Thai section of the Review tab: loads the lines when it opens and again after every save or approve.
export default function ThaiPanel() {
  const [rows, setRows] = useState<TranslationRow[]>([])
  const [problem, setProblem] = useState('')
  const [ready, setReady] = useState(false)

  const reload = useCallback(async () => {
    const out = await loadTranslations()
    setRows(out.rows)
    setProblem(out.problem)
    setReady(true)
  }, [])

  useEffect(() => { reload() }, [reload])

  if (!ready) return <div className="sum-l">Loading the Thai lines...</div>
  return <TranslationsPage rows={rows} problem={problem} onChanged={reload} />
}
