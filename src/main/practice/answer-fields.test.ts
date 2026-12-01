import { describe, expect, it } from 'vitest'
import { clipTextOf } from './answer-fields'

describe('clipping a text to its limit', () => {
  it('keeps a text within the limit, trimmed', () => {
    expect(clipTextOf('  Boa resposta.  ', 20)).toBe('Boa resposta.')
  })

  it('cuts a long text at a word boundary and ends it with an ellipsis', () => {
    expect(clipTextOf('uma resposta bem longa demais', 20)).toBe('uma resposta bem…')
  })

  it('never returns more characters than the limit', () => {
    expect(clipTextOf('a'.repeat(500), 400)).toHaveLength(400)
  })

  it('returns null for an empty text or a value that is not a string', () => {
    expect([clipTextOf('   ', 20), clipTextOf(42, 20)]).toEqual([null, null])
  })
})
