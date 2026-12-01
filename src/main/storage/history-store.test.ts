import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './database'
import { HistoryStore } from './history-store'

let history: HistoryStore

beforeEach(() => {
  history = new HistoryStore(openDatabase(':memory:'))
})

describe('saving dictations', () => {
  it('creates a dictation with status recorded', () => {
    const record = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1200 })
    expect(record.status).toBe('recorded')
    expect(record.durationMs).toBe(1200)
  })

  it('updates only the given fields', () => {
    const { id } = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1200 })
    const updated = history.update(id, { rawText: 'olá', engine: 'groq' })
    expect(updated).toMatchObject({ rawText: 'olá', engine: 'groq', durationMs: 1200 })
  })

  it('removes a dictation', () => {
    const { id } = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1200 })
    history.remove(id)
    expect(history.get(id)).toBeNull()
  })
})

describe('listing dictations', () => {
  it('lists newest first', () => {
    history.create({ createdAt: '2026-11-09T10:00:00.000Z', durationMs: 1000 })
    history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 2000 })
    expect(history.list('').map((r) => r.durationMs)).toEqual([2000, 1000])
  })

  it('filters by text without case sensitivity', () => {
    const { id } = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1000 })
    history.update(id, { finalText: 'Reunião com Ana' })
    history.create({ createdAt: '2026-11-10T11:00:00.000Z', durationMs: 1000 })
    expect(history.list('ana').map((r) => r.id)).toEqual([id])
  })

  it('finds dictations with audio older than a cutoff', () => {
    const old = history.create({ createdAt: '2026-11-01T10:00:00.000Z', durationMs: 1000 })
    history.update(old.id, { audioPath: 'C:/a.wav' })
    const recent = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1000 })
    history.update(recent.id, { audioPath: 'C:/b.wav' })
    expect(history.listWithAudioBefore('2026-11-05T00:00:00.000Z').map((r) => r.id)).toEqual([old.id])
  })
})

describe('searching with special characters', () => {
  it('treats percent signs in the search as literal text', () => {
    const discount = history.create({ createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1000 })
    history.update(discount.id, { finalText: 'desconto de 50% hoje' })
    const other = history.create({ createdAt: '2026-11-10T11:00:00.000Z', durationMs: 1000 })
    history.update(other.id, { finalText: 'são 500 reais' })
    expect(history.list('50%').map((r) => r.id)).toEqual([discount.id])
  })
})
