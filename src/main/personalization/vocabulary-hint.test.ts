import { describe, expect, it } from 'vitest'
import { HINT_BUDGET_CHARS, buildVocabularyHint, type HintEntry } from './vocabulary-hint'

const entry = (phrase: string, updatedAt: string, replacement: string | null = null): HintEntry => ({ phrase, replacement, updatedAt })

function manyEntries(): HintEntry[] {
  return Array.from({ length: 100 }, (_, index) =>
    entry(`Term${String(index).padStart(3, '0')}xxxxxxxxxx`, `2026-11-01T00:00:00.${String(index).padStart(3, '0')}Z`)
  )
}

describe('vocabulary hint', () => {
  it('returns undefined without entries', () => {
    expect(buildVocabularyHint([])).toBeUndefined()
  })

  it('lists the most recently updated words first', () => {
    const entries = [entry('Claude', '2026-11-01T00:00:00.000Z'), entry('Supabase', '2026-11-09T00:00:00.000Z')]
    expect(buildVocabularyHint(entries)).toBe('Supabase, Claude')
  })

  it('uses the replacement output instead of the spoken phrase', () => {
    expect(buildVocabularyHint([entry('btw', '2026-11-01T00:00:00.000Z', 'by the way')])).toBe('by the way')
  })

  it('leaves out terms without letters or digits', () => {
    const entries = [entry('traço', '2026-11-19T00:00:00.000Z', '-'), entry('Groq', '2026-11-18T00:00:00.000Z')]
    expect(buildVocabularyHint(entries)).toBe('Groq')
  })

  it('drops duplicates ignoring case', () => {
    const entries = [entry('supabase', '2026-11-02T00:00:00.000Z'), entry('x', '2026-11-01T00:00:00.000Z', 'Supabase')]
    expect(buildVocabularyHint(entries)).toBe('supabase')
  })

  it('stays within the character budget', () => {
    const hint = buildVocabularyHint(manyEntries())
    expect(hint?.length).toBeLessThanOrEqual(HINT_BUDGET_CHARS)
    expect(hint?.length).toBeGreaterThan(HINT_BUDGET_CHARS - 30)
  })

  it('starts with the newest term when the budget cuts the list', () => {
    expect(buildVocabularyHint(manyEntries())?.startsWith('Term099xxxxxxxxxx, ')).toBe(true)
  })
})
