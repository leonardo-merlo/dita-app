import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { historyPreview, parseWisprTimestamp, planWisprHistory, readWisprHistory, type WisprHistoryRow } from './wispr-history'

function row(overrides: Partial<WisprHistoryRow>): WisprHistoryRow {
  return { id: 'a', timestamp: '2026-11-10 18:25:51.509 +00:00', duration: 4.2, asrText: 'tipo bom dia', formattedText: 'Bom dia.', ...overrides }
}

describe('Wispr timestamps', () => {
  it('converts a UTC timestamp to ISO', () => {
    expect(parseWisprTimestamp('2026-11-10 18:25:51.509 +00:00')).toBe('2026-11-10T18:25:51.509Z')
  })

  it('applies the offset', () => {
    expect(parseWisprTimestamp('2026-11-10 15:25:51 -03:00')).toBe('2026-11-10T18:25:51.000Z')
  })

  it.each(['yesterday', '2026-13-40 99:00:00 +00:00', 42, null])('rejects %j', (value) => {
    expect(parseWisprTimestamp(value)).toBeNull()
  })
})

describe('planning the history import', () => {
  it('maps a row to an imported dictation', () => {
    expect(planWisprHistory([row({})], new Set()).entries).toEqual([
      { source: 'wispr', externalId: 'a', createdAt: '2026-11-10T18:25:51.509Z', durationMs: 4200, rawText: 'tipo bom dia', finalText: 'Bom dia.' }
    ])
  })

  it('uses one text when the other is empty', () => {
    const [entry] = planWisprHistory([row({ asrText: null, formattedText: ' Olá. ' })], new Set()).entries
    expect([entry?.rawText, entry?.finalText]).toEqual(['Olá.', 'Olá.'])
  })

  it('uses zero for a missing duration', () => {
    expect(planWisprHistory([row({ duration: null })], new Set()).entries[0]?.durationMs).toBe(0)
  })

  it('skips rows without text or with a bad timestamp', () => {
    const plan = planWisprHistory([row({ id: 'x', asrText: '', formattedText: null }), row({ id: 'y', timestamp: 'bad' })], new Set())
    expect([plan.entries.length, plan.skippedCount]).toEqual([0, 2])
  })

  it('counts rows already imported', () => {
    const plan = planWisprHistory([row({ id: 'a' }), row({ id: 'b' })], new Set(['a']))
    expect([plan.entries.map((entry) => entry.externalId), plan.importedCount]).toEqual([['b'], 1])
  })

  it('summarizes the plan for the preview', () => {
    const plan = planWisprHistory(
      [row({ id: 'b', timestamp: '2026-11-10 10:00:00 +00:00' }), row({ id: 'a', timestamp: '2026-05-01 10:00:00 +00:00' })],
      new Set()
    )
    expect(historyPreview(plan)).toEqual({
      newCount: 2,
      importedCount: 0,
      skippedCount: 0,
      firstAt: '2026-05-01T10:00:00.000Z',
      lastAt: '2026-11-10T10:00:00.000Z'
    })
  })
})

describe('reading Wispr history', () => {
  it('reads only formatted and raw transcript rows', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE History (transcriptEntityId VARCHAR(36) PRIMARY KEY, timestamp DATETIME, duration FLOAT, status VARCHAR(255), asrText TEXT, formattedText TEXT)')
    const insert = db.prepare('INSERT INTO History VALUES (?, ?, 1, ?, ?, ?)')
    insert.run('1', '2026-11-10 10:00:00 +00:00', 'formatted', 'a', 'A.')
    insert.run('2', '2026-11-10 11:00:00 +00:00', 'raw_transcript', 'b', null)
    insert.run('3', '2026-11-10 12:00:00 +00:00', 'dismissed', 'c', 'C.')
    expect(readWisprHistory(db)?.map((item) => item.id)).toEqual(['1', '2'])
  })

  it('returns null when the History table is missing', () => {
    expect(readWisprHistory(new DatabaseSync(':memory:'))).toBeNull()
  })
})
