import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { readDatedTexts } from './coach-rows'

let db: Db

function addDictation(createdAt: string, rawText: string, status: 'done' | 'failed' = 'done'): void {
  const history = new HistoryStore(db)
  const { id } = history.create({ createdAt, durationMs: 1000 })
  history.update(id, { status, rawText, finalText: `${rawText} final`, wordCount: 1 })
}

function addImported(createdAt: string, rawText: string): void {
  new ImportedDictationStore(db, () => new Date()).insert({ source: 'wispr', externalId: createdAt, createdAt, durationMs: 1000, rawText, finalText: rawText })
}

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('reading the raw text of a window', () => {
  it('combines done dictations and imported ones in date order', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'segundo')
    addImported('2026-11-09T10:00:00.000Z', 'primeiro')
    expect(readDatedTexts(db, '2026-11-05T00:00:00.000Z', '2026-11-12T00:00:00.000Z')).toEqual([
      { createdAt: '2026-11-09T10:00:00.000Z', rawText: 'primeiro' },
      { createdAt: '2026-11-10T10:00:00.000Z', rawText: 'segundo' }
    ])
  })

  it('skips failed dictations and rows outside the window', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'falhou', 'failed')
    addImported('2026-11-01T10:00:00.000Z', 'antes')
    addImported('2026-11-12T00:00:00.000Z', 'no fim')
    expect(readDatedTexts(db, '2026-11-05T00:00:00.000Z', '2026-11-12T00:00:00.000Z')).toEqual([])
  })

  it('creates the coach tables', () => {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'coach_%' ORDER BY name").all() as unknown as Array<{ name: string }>
    expect(tables.map((table) => table.name)).toEqual(['coach_focuses', 'coach_reviews'])
  })
})
