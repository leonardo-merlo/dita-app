import { describe, expect, it } from 'vitest'
import { foldText, normalizeKey } from './normalize'

describe('folding text for comparison', () => {
  it('lowercases and removes accents', () => {
    expect(foldText('Ação RÁPIDA')).toBe('acao rapida')
  })
})

describe('normalized keys', () => {
  it('collapses spaces and punctuation between words', () => {
    expect(normalizeKey('  My,  email - address. ')).toBe('my email address')
  })

  it('ignores case and accents', () => {
    expect(normalizeKey('Reunião')).toBe(normalizeKey('reuniao'))
  })

  it('treats curly and straight apostrophes the same', () => {
    expect(normalizeKey('don’t')).toBe(normalizeKey("don't"))
  })

  it('keeps characters that are not separators', () => {
    expect(normalizeKey('alex@example.com')).toBe('alex@example com')
  })
})
