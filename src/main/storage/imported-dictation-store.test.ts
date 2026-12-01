import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from './database'
import { ImportedDictationStore, type ImportedDictationInput } from './imported-dictation-store'

let db: Db
let store: ImportedDictationStore

const INPUT: ImportedDictationInput = {
  source: 'wispr',
  externalId: 'abc',
  createdAt: '2026-11-10T18:25:51.509Z',
  durationMs: 4200,
  rawText: 'tipo bom dia pessoal',
  finalText: 'Bom dia, pessoal.'
}

beforeEach(() => {
  db = openDatabase(':memory:')
  store = new ImportedDictationStore(db, () => new Date('2026-11-11T12:00:00.000Z'))
})

describe('storing imported dictations', () => {
  it('inserts a row with the word count of the final text', () => {
    store.insert(INPUT)
    const row = db.prepare('SELECT word_count, imported_at FROM imported_dictations').get() as { word_count: number; imported_at: string }
    expect(row).toEqual({ word_count: 3, imported_at: '2026-11-11T12:00:00.000Z' })
  })

  it('ignores a second insert with the same source and external id', () => {
    store.insert(INPUT)
    store.insert({ ...INPUT, rawText: 'changed' })
    expect(store.count()).toBe(1)
  })

  it('lists the external ids of one source', () => {
    store.insert(INPUT)
    store.insert({ ...INPUT, externalId: 'def' })
    expect([...store.externalIds('wispr')].sort()).toEqual(['abc', 'def'])
  })
})
