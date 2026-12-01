import type { DictionaryEntry } from '@shared/types'

export const HINT_BUDGET_CHARS = 600

export type HintEntry = Pick<DictionaryEntry, 'phrase' | 'replacement' | 'updatedAt'>

export function buildVocabularyHint(entries: HintEntry[]): string | undefined {
  const sorted = [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const seen = new Set<string>()
  const terms: string[] = []
  let length = 0
  for (const entry of sorted) {
    const term = entry.replacement ?? entry.phrase
    const key = term.toLowerCase()
    // A symbol such as "-" teaches Whisper nothing and would become the opening term the echo check relies on.
    if (!/[\p{L}\p{N}]/u.test(term)) continue
    const added = (terms.length === 0 ? 0 : 2) + term.length
    if (seen.has(key) || length + added > HINT_BUDGET_CHARS) continue
    seen.add(key)
    terms.push(term)
    length += added
  }
  return terms.length === 0 ? undefined : terms.join(', ')
}
