// One loading look for the whole admin page: an orange ring that spins plus a short word.
// Two uses:
//  - `cover`: dims the content already on screen (used while the Refresh button re-reads the page). The parent must be `position: relative` (class "ld-host").
//  - without `cover`: fills its own space with the spinner (used while a panel loads for the first time, when there is nothing to dim yet).
// The ring is a shape and the word is text, so it never relies on colour alone.
export default function Loading({ label = 'Loading...', cover = false }: { label?: string; cover?: boolean }) {
  return (
    <div className={cover ? 'ld ld-cover' : 'ld'} role="status" aria-live="polite">
      <span className="ld-ring" aria-hidden="true" />
      <span className="ld-word">{label}</span>
    </div>
  )
}
