import { describe, expect, it } from 'vitest'
import { matchesQuery } from './matches-query'

describe('search matching', () => {
  it('matches everything with an empty query', () => {
    expect(matchesQuery('  ', 'Supabase')).toBe(true)
  })

  it('ignores case and accents', () => {
    expect(matchesQuery('reuniao', 'Reunião semanal')).toBe(true)
  })

  it('checks every field', () => {
    expect(matchesQuery('way', 'btw', 'by the way')).toBe(true)
  })

  it('rejects a text that does not contain the query', () => {
    expect(matchesQuery('claude', 'Supabase')).toBe(false)
  })
})
