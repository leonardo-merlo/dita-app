import { describe, expect, it } from 'vitest'
import {
  MAX_EXPANSION_LENGTH,
  MAX_PHRASE_LENGTH,
  ValidationError,
  isUniqueViolation,
  validateDictionaryInput,
  validateSnippetInput
} from './validation'

describe('dictionary input', () => {
  it('trims the phrase and stores an empty replacement as null', () => {
    expect(validateDictionaryInput({ phrase: '  Supabase ', replacement: '  ' })).toEqual({ phrase: 'Supabase', replacement: null })
  })

  it('keeps a trimmed replacement', () => {
    expect(validateDictionaryInput({ phrase: 'btw', replacement: ' by the way ' })).toEqual({ phrase: 'btw', replacement: 'by the way' })
  })

  it('rejects a replacement that is not text', () => {
    expect(() => validateDictionaryInput({ phrase: 'btw', replacement: 5 })).toThrow('Replacement must be text')
  })

  it('rejects an empty phrase', () => {
    expect(() => validateDictionaryInput({ phrase: '   ', replacement: null })).toThrow('Word cannot be empty')
  })

  it('rejects a phrase without letters or digits', () => {
    expect(() => validateDictionaryInput({ phrase: '...', replacement: null })).toThrow(ValidationError)
  })

  it('rejects a phrase over the limit', () => {
    expect(() => validateDictionaryInput({ phrase: 'a'.repeat(MAX_PHRASE_LENGTH + 1), replacement: null })).toThrow(
      `Word must be at most ${MAX_PHRASE_LENGTH} characters`
    )
  })

  it('rejects a non-object input', () => {
    expect(() => validateDictionaryInput('Supabase')).toThrow('Word cannot be empty')
  })
})

describe('snippet input', () => {
  it('trims the trigger and the expansion', () => {
    expect(validateSnippetInput({ trigger: ' my email ', expansion: ' alex@example.com\n' })).toEqual({
      trigger: 'my email',
      expansion: 'alex@example.com'
    })
  })

  it('rejects an empty expansion', () => {
    expect(() => validateSnippetInput({ trigger: 'my email', expansion: '' })).toThrow('Expansion cannot be empty')
  })

  it('rejects an expansion over the limit', () => {
    expect(() => validateSnippetInput({ trigger: 'x', expansion: 'a'.repeat(MAX_EXPANSION_LENGTH + 1) })).toThrow(ValidationError)
  })
})

describe('unique constraint errors', () => {
  it('recognizes a SQLite unique violation', () => {
    expect(isUniqueViolation(new Error('UNIQUE constraint failed: snippets.trigger_key'))).toBe(true)
  })

  it('ignores other errors', () => {
    expect(isUniqueViolation(new Error('disk I/O error'))).toBe(false)
  })
})
