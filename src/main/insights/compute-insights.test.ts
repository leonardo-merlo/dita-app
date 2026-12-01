import { beforeEach, describe, expect, it } from 'vitest'
import type { InsightsRequest } from '@shared/types'
import { openDatabase, type Db } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { computeInsights, periodWindow } from './compute-insights'

const NOW = new Date(2026, 10, 11, 12)
let db: Db

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString()
}

function addDictation(createdAt: string, text: string): void {
  const history = new HistoryStore(db)
  const { id } = history.create({ createdAt, durationMs: 60_000 })
  history.update(id, { status: 'done', rawText: text, finalText: text, wordCount: text.split(' ').length })
}

function request(period: InsightsRequest['period']): InsightsRequest {
  return { period, now: NOW.toISOString(), fillerWords: ['tipo'], typingWpm: 40 }
}

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('period windows', () => {
  it('starts 30 days ago with a previous window of the same length', () => {
    expect(periodWindow('30d', NOW)).toEqual({ start: daysAgo(30), previousStart: daysAgo(60) })
  })

  it('has no start for all time', () => {
    expect(periodWindow('all', NOW)).toEqual({ start: null, previousStart: null })
  })
})

describe('computing insights', () => {
  it('counts only the rows inside the period', () => {
    addDictation(daysAgo(10), 'um dois')
    addDictation(daysAgo(40), 'três quatro cinco')
    expect([computeInsights(db, request('30d')).totals.words, computeInsights(db, request('all')).totals.words]).toEqual([2, 5])
  })

  it('compares filler words with the previous period', () => {
    addDictation(daysAgo(10), 'tipo a')
    addDictation(daysAgo(40), 'a b c tipo')
    expect(computeInsights(db, request('30d')).patterns.fillers[0]?.previousPer100).toBe(25)
  })

  it('uses every row for the streaks', () => {
    for (let days = 0; days <= 8; days++) addDictation(daysAgo(days), 'dia')
    expect(computeInsights(db, request('7d')).streaks.days).toBe(9)
  })

  it('ignores rows dated after now', () => {
    addDictation(daysAgo(1), 'um dois')
    addDictation(new Date(NOW.getTime() + 3_600_000).toISOString(), 'três quatro cinco')
    expect(computeInsights(db, request('30d')).totals.words).toBe(2)
  })

  it('counts imported dictations', () => {
    new ImportedDictationStore(db, () => NOW).insert({ source: 'wispr', externalId: 'x', createdAt: daysAgo(3), durationMs: 1000, rawText: 'oi', finalText: 'Oi.' })
    const insights = computeInsights(db, request('30d'))
    expect([insights.importedCount, insights.totals.dictations]).toEqual([1, 1])
  })
})
