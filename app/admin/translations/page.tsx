import { requireAdmin } from '../../../lib/admin/session'
import { supabaseAdmin } from '../../../lib/supabaseAdmin'
import TranslationsPage, { type TranslationRow } from './TranslationsPage'

export const dynamic = 'force-dynamic'

// Thai lines for the app (issue #33). Private: same login as /admin. Empty list with a note until supabase/sql/translations.sql has been run.
export default async function Page() {
  await requireAdmin()
  const db = supabaseAdmin()
  const rows: TranslationRow[] = []
  let problem = ''
  for (let from = 0; from < 5000; from += 1000) {
    const { data, error } = await db
      .from('translations')
      .select('key,text,english,approved,updated_at')
      .eq('lang', 'th')
      .order('key')
      .range(from, from + 999)
    if (error) { problem = 'The translations table cannot be read yet. It is created when the Thai release is prepared.'; break }
    rows.push(...((data ?? []) as TranslationRow[]))
    if (!data || data.length < 1000) break
  }
  return <TranslationsPage rows={rows} problem={problem} />
}
