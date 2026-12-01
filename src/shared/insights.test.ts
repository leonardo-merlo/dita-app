import { describe, expect, it } from 'vitest'
import { DEFAULT_FILLER_WORDS, fillerWordError, isInsightsPeriod, isValidFillerList, isValidTypingWpm } from './insights'

describe('filler word validation', () => {
  it('accepts a new word', () => {
    expect(fillerWordError('pois é', ['tipo'])).toBeNull()
  })

  it('rejects an empty word', () => {
    expect(fillerWordError('   ', [])).toBe('Enter a word or phrase')
  })

  it('rejects a word over 40 characters', () => {
    expect(fillerWordError('a'.repeat(41), [])).toBe('Use at most 40 characters')
  })

  it('rejects a word without letters', () => {
    expect(fillerWordError('123 ?!', [])).toBe('Use at least one letter')
  })

  it('rejects a duplicate ignoring case and accents', () => {
    expect(fillerWordError('NE', ['né'])).toBe('Already in the list')
  })

  it('accepts a word of exactly 40 characters', () => {
    expect(fillerWordError('a'.repeat(40), [])).toBeNull()
  })

  it('rejects a duplicate that differs only by a hyphen', () => {
    expect(fillerWordError('na-verdade', ['na verdade'])).toBe('Already in the list')
  })

  it('rejects a word when the list is full', () => {
    const full = Array.from({ length: 50 }, (_, index) => `palavra ${String.fromCharCode(97 + (index % 26))}${index}`)
    expect(fillerWordError('outra', full)).toBe('The list is full (50 words)')
  })
})

describe('filler list setting', () => {
  it('accepts the default list', () => {
    expect(isValidFillerList([...DEFAULT_FILLER_WORDS])).toBe(true)
  })

  it('accepts an empty list', () => {
    expect(isValidFillerList([])).toBe(true)
  })

  it('accepts a list of 50 words', () => {
    expect(isValidFillerList(Array.from({ length: 50 }, (_, index) => `palavra a${index}`))).toBe(true)
  })

  it('rejects a list of 51 words', () => {
    expect(isValidFillerList(Array.from({ length: 51 }, (_, index) => `palavra a${index}`))).toBe(false)
  })

  it.each([[['tipo', 'Tipo']], [[' tipo']], [['tipo', 3]], ['tipo'], [null]])('rejects %j', (value) => {
    expect(isValidFillerList(value)).toBe(false)
  })
})

describe('typing speed setting', () => {
  it.each([10, 40, 200])('accepts %s', (value) => {
    expect(isValidTypingWpm(value)).toBe(true)
  })

  it.each([9, 201, 40.5, '40', null])('rejects %j', (value) => {
    expect(isValidTypingWpm(value)).toBe(false)
  })
})

describe('periods', () => {
  it('recognizes the four periods', () => {
    expect(['7d', '30d', '12m', 'all'].every(isInsightsPeriod)).toBe(true)
  })

  it('rejects anything else', () => {
    expect([undefined, '1y', 30].some(isInsightsPeriod)).toBe(false)
  })
})
