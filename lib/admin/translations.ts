// Placeholder check for Thai lines (admin Translations page). A Thai line must keep the same placeholders and tags as the English
// one, otherwise the app would show "{{n}}" or break a bold part. Pure function, used by the page (live warning) and the server action.
// Tokens: {{name}}, <tag> / </tag>, {name|plural}, {s:n}, **bold** markers. For the single-brace forms only the part before | or : counts
// (Thai drops the plural "s" on purpose).

function tokens(s: string): string[] {
  const out: string[] = []
  for (const m of s.matchAll(/\{\{\s*(\w+)\s*\}\}|<\/?\w+\s*\/?>|\{([^{}]+)\}|\*\*/g)) {
    if (m[1]) out.push('{{' + m[1] + '}}')
    else if (m[2]) out.push('{' + m[2].split(/[|:]/)[0].trim() + '}')
    else out.push(m[0])
  }
  // {s:n} is the English plural "s": Thai has none, so it may be left out (and is never required).
  return out.filter((t) => t !== '{s}').sort()
}

// Returns a plain-words problem, or '' when the placeholders match.
export function placeholderProblem(english: string | null, thai: string): string {
  if (english == null) return ''
  const a = tokens(english)
  const b = tokens(thai)
  const missing = a.filter((t) => { const i = b.indexOf(t); if (i < 0) return true; b.splice(i, 1); return false })
  const extra = b
  if (!missing.length && !extra.length) return ''
  const parts: string[] = []
  if (missing.length) parts.push('missing ' + Array.from(new Set(missing)).join(' '))
  if (extra.length) parts.push('extra ' + Array.from(new Set(extra)).join(' '))
  return 'Placeholders differ from the English: ' + parts.join('; ') + '.'
}
