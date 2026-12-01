import { describe, expect, it } from 'vitest'
import type { DictationRecord } from '@shared/types'
import { groupByDay } from './group-by-day'

function record(id: number, localDate: Date): DictationRecord {
  return {
    id,
    createdAt: localDate.toISOString(),
    durationMs: 1000,
    audioPath: null,
    rawText: null,
    finalText: 'x',
    engine: 'groq',
    status: 'done',
    error: null,
    wordCount: 1
  }
}

const NOW = new Date(2026, 10, 10, 15, 0)

describe('history grouping', () => {
  it('labels today and yesterday', () => {
    const groups = groupByDay([record(1, new Date(2026, 10, 10, 9)), record(2, new Date(2026, 10, 9, 9))], NOW)
    expect(groups.map((group) => group.label)).toEqual(['Today', 'Yesterday'])
  })

  it('uses a short date for older days', () => {
    expect(groupByDay([record(1, new Date(2026, 9, 15, 19, 57))], NOW)[0]?.label).toBe('Thu, Oct 15')
  })

  it('keeps the given order inside a day', () => {
    const groups = groupByDay([record(2, new Date(2026, 10, 10, 11)), record(1, new Date(2026, 10, 10, 9))], NOW)
    expect(groups[0]?.records.map((item) => item.id)).toEqual([2, 1])
  })
})
