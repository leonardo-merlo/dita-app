import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { countImported, readTextRows, readUsageRows } from './insights-rows'

let db: Db

function addDictation(createdAt: string, text: string, status: 'done' | 'failed' = 'done'): void {
  const history = new HistoryStore(db)
  const { id } = history.create({ createdAt, durationMs: 1000 })
  history.update(id, { status, rawText: `${text} raw`, finalText: text, wordCount: text.split(' ').length })
}

function addImported(createdAt: string, text: string): void {
  new ImportedDictationStore(db, () => new Date()).insert({ source: 'wispr', externalId: createdAt, createdAt, durationMs: 2000, rawText: text, finalText: text })
}

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('reading usage rows', () => {
  it('combines done dictations and imported ones in date order', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'um dois')
    addImported('2026-11-01T10:00:00.000Z', 'três')
    expect(readUsageRows(db)).toEqual([
      { createdAt: '2026-11-01T10:00:00.000Z', durationMs: 2000, wordCount: 1 },
      { createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1000, wordCount: 2 }
    ])
  })

  it('skips dictations that are not done', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'um dois', 'failed')
    expect(readUsageRows(db)).toEqual([])
  })
})

describe('reading text rows', () => {
  it('returns raw and final text inside the window', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'dentro')
    addDictation('2026-10-01T10:00:00.000Z', 'fora')
    expect(readTextRows(db, '2026-11-01T00:00:00.000Z', '2026-11-11T00:00:00.000Z')).toEqual([{ rawText: 'dentro raw', finalText: 'dentro' }])
  })

  it('reads everything before the end without a start', () => {
    addDictation('2026-10-01T10:00:00.000Z', 'antigo')
    expect(readTextRows(db, null, '2026-11-11T00:00:00.000Z')).toHaveLength(1)
  })

  it('excludes a row at the end of the window', () => {
    addDictation('2026-11-11T00:00:00.000Z', 'limite')
    expect(readTextRows(db, null, '2026-11-11T00:00:00.000Z')).toEqual([])
  })
})

describe('counting imported dictations', () => {
  it('counts the imported rows', () => {
    addImported('2026-11-01T10:00:00.000Z', 'um')
    expect(countImported(db)).toBe(1)
  })
})
