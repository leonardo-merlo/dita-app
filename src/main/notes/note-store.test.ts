import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../storage/database'
import { NoteStore } from './note-store'

let store: NoteStore

beforeEach(() => {
  store = new NoteStore(openDatabase(':memory:'))
})

describe('saving notes', () => {
  it('creates an open note without summary or segments', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    expect(store.get(id)).toMatchObject({ title: 'New note', endedAt: null, durationMs: 0, summary: null, segments: [] })
  })

  it('finishes a note with its end and duration', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    store.finish(id, '2026-11-18T10:30:00.000Z', 1_800_000)
    expect(store.get(id)).toMatchObject({ endedAt: '2026-11-18T10:30:00.000Z', durationMs: 1_800_000 })
  })

  it('renames a note', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    store.rename(id, 'Weekly sync')
    expect(store.get(id)?.title).toBe('Weekly sync')
  })

  it('saves the summary with its action items', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    store.setSummary(id, { summary: 'We agreed on the plan.', actionItems: ['Send the deck'] })
    expect(store.get(id)?.summary).toEqual({ summary: 'We agreed on the plan.', actionItems: ['Send the deck'] })
  })
})

describe('reading segments', () => {
  it('returns segments ordered by their start time', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    store.addSegment(id, { startedMs: 5_000, speaker: 'others', text: 'second' })
    store.addSegment(id, { startedMs: 0, speaker: 'me', text: 'first' })
    expect(store.segments(id).map((segment) => [segment.speaker, segment.text])).toEqual([
      ['me', 'first'],
      ['others', 'second']
    ])
  })

  it('keeps the segments of each note apart', () => {
    const first = store.create('A', '2026-11-18T10:00:00.000Z')
    const second = store.create('B', '2026-11-18T11:00:00.000Z')
    store.addSegment(first.id, { startedMs: 0, speaker: 'me', text: 'only in A' })
    expect(store.segments(second.id)).toEqual([])
  })
})

describe('listing notes', () => {
  it('lists the newest note first', () => {
    store.create('Older', '2026-11-17T10:00:00.000Z')
    store.create('Newer', '2026-11-18T10:00:00.000Z')
    expect(store.list().map((note) => note.title)).toEqual(['Newer', 'Older'])
  })

  it('finds notes left open with the start of their last segment', () => {
    const open = store.create('Open', '2026-11-18T10:00:00.000Z')
    const done = store.create('Done', '2026-11-18T11:00:00.000Z')
    store.finish(done.id, '2026-11-18T11:10:00.000Z', 600_000)
    store.addSegment(open.id, { startedMs: 15_000, speaker: 'me', text: 'hi' })
    expect(store.unfinished()).toEqual([{ id: open.id, startedAt: '2026-11-18T10:00:00.000Z', lastSegmentMs: 15_000 }])
  })
})

describe('deleting notes', () => {
  it('removes the note and its segments', () => {
    const { id } = store.create('New note', '2026-11-18T10:00:00.000Z')
    store.addSegment(id, { startedMs: 0, speaker: 'me', text: 'hi' })
    store.remove(id)
    expect([store.get(id), store.segments(id)]).toEqual([null, []])
  })
})
