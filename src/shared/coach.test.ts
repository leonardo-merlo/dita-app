import { describe, expect, it } from 'vitest'
import { isFocusKind, isValidTargetPercent, targetValueOf } from './coach'

describe('validating a target percent', () => {
  it('accepts whole numbers from 1 to 90', () => {
    expect([1, 25, 90].every(isValidTargetPercent)).toBe(true)
  })

  it('rejects values outside the range, fractions and strings', () => {
    expect([0, 91, 2.5, '25', null].some(isValidTargetPercent)).toBe(false)
  })
})

describe('computing the target value', () => {
  it('lowers the baseline by the percent, rounded to one decimal', () => {
    expect(targetValueOf(8, 25)).toBe(6)
    expect(targetValueOf(12.5, 30)).toBe(8.8)
  })

  it('returns null without a target', () => {
    expect(targetValueOf(8, null)).toBeNull()
  })
})

describe('recognizing focus kinds', () => {
  it('accepts the three kinds and nothing else', () => {
    expect(['expression', 'averageSentence', 'longSentences'].every(isFocusKind)).toBe(true)
    expect(isFocusKind('words')).toBe(false)
  })
})
