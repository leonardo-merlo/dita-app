import { describe, expect, it } from 'vitest'
import { computeHeatmap, computePeak, computeStreaks, computeTotals, localDayKey, type UsageRow } from './usage-stats'

const NOW = new Date(2026, 10, 11, 12)

function row(date: Date, wordCount = 10, durationMs = 6_000): UsageRow {
  return { createdAt: date.toISOString(), durationMs, wordCount }
}

function daysAgo(days: number, hour = 10): Date {
  return new Date(2026, 10, 11 - days, hour)
}

describe('totals', () => {
  it('sums words, dictations and minutes', () => {
    const totals = computeTotals([row(NOW, 100, 60_000), row(NOW, 100, 60_000)], 40)
    expect([totals.words, totals.dictations, totals.minutes]).toEqual([200, 2, 2])
  })

  it('computes words per minute and time saved', () => {
    const totals = computeTotals([row(NOW, 100, 60_000), row(NOW, 100, 60_000)], 40)
    expect([totals.wpm, totals.savedMinutes]).toEqual([100, 3])
  })

  it('floors time saved at zero', () => {
    expect(computeTotals([row(NOW, 10, 600_000)], 40).savedMinutes).toBe(0)
  })

  it('has no words per minute without recorded time', () => {
    expect(computeTotals([], 40).wpm).toBeNull()
  })
})

describe('peak time', () => {
  it('finds the weekday and hour with the most words', () => {
    const { peak, wordsByHour } = computePeak([row(new Date(2026, 10, 13, 16), 100), row(new Date(2026, 10, 9, 9), 50)])
    expect([peak, wordsByHour[16]]).toEqual([{ weekday: 4, hour: 16 }, 100])
  })

  it('prefers the earliest weekday on a tie', () => {
    expect(computePeak([row(new Date(2026, 10, 13, 16), 50), row(new Date(2026, 10, 9, 9), 50)]).peak).toEqual({ weekday: 0, hour: 9 })
  })

  it('has no peak without words', () => {
    expect(computePeak([]).peak).toBeNull()
  })
})

describe('heatmap', () => {
  it('covers 53 weeks from Monday to the Sunday of this week', () => {
    const days = computeHeatmap([], NOW)
    expect([days.length, days[0]?.date, days.at(-1)?.date]).toEqual([371, '2025-11-10', '2026-11-15'])
  })

  it('marks days after today as future', () => {
    const days = computeHeatmap([], NOW)
    expect([days.find((day) => day.date === '2026-11-11')?.future, days.find((day) => day.date === '2026-11-12')?.future]).toEqual([false, true])
  })

  it('assigns levels by quartile of active days', () => {
    const days = computeHeatmap([row(daysAgo(1), 10), row(daysAgo(2), 20), row(daysAgo(3), 30), row(daysAgo(4), 40)], NOW)
    const levels = [4, 3, 2, 1].map((ago) => days.find((day) => day.date === localDayKey(daysAgo(ago)))?.level)
    expect(levels).toEqual([4, 3, 2, 1])
  })

  it('gives future days no words', () => {
    const days = computeHeatmap([row(daysAgo(-1), 50)], NOW)
    expect(days.find((day) => day.date === '2026-11-12')?.words).toBe(0)
  })

  it('places a late evening dictation on its local day', () => {
    const days = computeHeatmap([row(new Date(2026, 10, 10, 23, 30), 25)], NOW)
    expect(days.find((day) => day.date === '2026-11-10')?.words).toBe(25)
  })

  it('uses level 0 for days without words', () => {
    expect(computeHeatmap([], NOW).every((day) => day.level === 0)).toBe(true)
  })
})

describe('streaks', () => {
  it('counts days in a row up to today', () => {
    const rows = [row(daysAgo(0)), row(daysAgo(1)), row(daysAgo(2)), row(daysAgo(4))]
    expect(computeStreaks(rows, NOW).days).toBe(3)
  })

  it('counts from yesterday when there is nothing today yet', () => {
    expect(computeStreaks([row(daysAgo(1)), row(daysAgo(2))], NOW).days).toBe(2)
  })

  it('is zero after a missed day', () => {
    expect(computeStreaks([row(daysAgo(2))], NOW).days).toBe(0)
  })

  it('counts weeks in a row across a week boundary', () => {
    const rows = [row(new Date(2026, 10, 9)), row(new Date(2026, 10, 8)), row(new Date(2026, 9, 28))]
    expect(computeStreaks(rows, NOW).weeks).toBe(3)
  })

  it('counts weeks from last week when this week has nothing yet', () => {
    expect(computeStreaks([row(new Date(2026, 10, 8)), row(new Date(2026, 10, 1))], NOW).weeks).toBe(2)
  })
})
