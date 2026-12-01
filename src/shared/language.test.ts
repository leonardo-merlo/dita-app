import { describe, expect, it } from 'vitest'
import { resolveLanguage } from './language'

describe('resolveLanguage', () => {
  it('returns the chosen language when one is set', () => {
    expect(resolveLanguage('en', 'pt-BR')).toBe('en')
  })

  it('follows a Portuguese system locale on auto', () => {
    expect(resolveLanguage('auto', 'pt-BR')).toBe('pt')
  })

  it('falls back to English for any other system locale on auto', () => {
    expect(resolveLanguage('auto', 'de-DE')).toBe('en')
  })
})
