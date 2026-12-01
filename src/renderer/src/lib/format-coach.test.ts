import { describe, expect, it } from 'vitest'
import type { CoachFocus, FocusProgress } from '@shared/types'
import { compareStats, firstLine, focusMetricLabel, focusResult, formatDayLabel, formatFocusValue, formatReviewDate, formatUpdatedAt, localDateKey } from './format-coach'

function progress(focus: Partial<CoachFocus>, targetValue: number | null): FocusProgress {
  return {
    focus: {
      id: 1,
      reviewId: 1,
      kind: 'expression',
      expression: 'tipo',
      title: 'Menos tipo',
      baseline: 8,
      targetPercent: 25,
      startedAt: '',
      endsAt: '',
      finalValue: 5,
      status: 'done',
      ...focus
    },
    targetValue,
    current: null,
    days: [],
    dayNumber: 7
  }
}

describe('formatting focus values', () => {
  it('formats each kind with one decimal', () => {
    expect([formatFocusValue('expression', 2), formatFocusValue('averageSentence', 12.34), formatFocusValue('longSentences', 5)]).toEqual([
      '2.0 per 100 words',
      '12.3 words per sentence',
      '5.0% long sentences'
    ])
  })

  it('shows a dash without a value', () => {
    expect(formatFocusValue('expression', null)).toBe('—')
  })

  it('labels the metric', () => {
    expect(focusMetricLabel('expression', 'tipo')).toBe('Uses of “tipo” per 100 words')
  })
})

describe('describing a focus result', () => {
  it('says the target was met', () => {
    expect(focusResult(progress({ finalValue: 5 }, 6))).toBe('Target met · 8.0 → 5.0 per 100 words')
  })

  it('says the target was missed', () => {
    expect(focusResult(progress({ finalValue: 7 }, 6))).toBe('Target missed · 8.0 → 7.0 per 100 words')
  })

  it('shows only before and after without a target', () => {
    expect(focusResult(progress({ targetPercent: null }, null))).toBe('8.0 per 100 words → 5.0 per 100 words')
  })

  it('reports a focus with no dictations', () => {
    expect(focusResult(progress({ finalValue: null }, 6))).toBe('Nothing to measure during this focus')
  })

  it('returns null while the focus is active', () => {
    expect(focusResult(progress({ status: 'active' }, 6))).toBeNull()
  })
})

describe('comparing review stats', () => {
  it('pairs the previous and current values', () => {
    const previous = { rawWords: 1, fillerPer100: 12, averageSentence: 14, longPercent: null }
    const current = { rawWords: 1, fillerPer100: 9.5, averageSentence: 12.5, longPercent: 0 }
    expect(compareStats(previous, current).map((item) => item.value)).toEqual(['12.0 → 9.5', '14.0 → 12.5 words', '— → 0.0%'])
  })
})

describe('formatting dates and text', () => {
  it('formats a review date', () => {
    expect(formatReviewDate(new Date(2026, 10, 12, 12).toISOString())).toBe('Nov 12, 2026')
  })

  it('builds local date keys and day labels', () => {
    expect(localDateKey(new Date(2026, 10, 12, 23))).toBe('2026-11-12')
    expect(formatDayLabel('2026-11-12')).toBe('Thu')
  })

  it('cuts the first line of a summary', () => {
    expect(firstLine(`${'a'.repeat(100)}\nsegunda`, 10)).toBe('aaaaaaaaa…')
  })
})

describe('formatting when a review was updated', () => {
  it('formats an afternoon time in English as month/day and 12-hour clock', () => {
    expect(formatUpdatedAt(new Date(2026, 10, 18, 14, 32).toISOString(), 'en')).toEqual({ date: '11/18', time: '2:32 PM' })
  })

  it('formats the same time in Portuguese as day/month and 24-hour clock', () => {
    expect(formatUpdatedAt(new Date(2026, 10, 18, 14, 32).toISOString(), 'pt')).toEqual({ date: '18/11', time: '14:32' })
  })

  it('shows midnight as 12 AM in English', () => {
    expect(formatUpdatedAt(new Date(2026, 0, 5, 0, 7).toISOString(), 'en')).toEqual({ date: '01/05', time: '12:07 AM' })
  })

  it('shows noon as 12 PM in English', () => {
    expect(formatUpdatedAt(new Date(2026, 0, 5, 12, 0).toISOString(), 'en').time).toBe('12:00 PM')
  })
})
