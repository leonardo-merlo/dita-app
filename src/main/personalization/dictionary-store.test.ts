import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../storage/database'
import { DictionaryStore } from './dictionary-store'
import { ValidationError } from './validation'

let time = Date.parse('2026-11-10T10:00:00.000Z')
let store: DictionaryStore

beforeEach(() => {
  time = Date.parse('2026-11-10T10:00:00.000Z')
  store = new DictionaryStore(openDatabase(':memory:'), () => new Date(time))
})

describe('adding words', () => {
  it('creates a vocabulary word with a null replacement', () => {
    expect(store.create({ phrase: 'Supabase', replacement: null })).toMatchObject({
      phrase: 'Supabase',
      replacement: null,
      source: 'manual',
      createdAt: '2026-11-10T10:00:00.000Z'
    })
  })

  it('records the import source', () => {
    expect(store.create({ phrase: 'Claude', replacement: null }, 'wispr-import').source).toBe('wispr-import')
  })

  it('rejects malformed input', () => {
    expect(() => store.create(null)).toThrow(ValidationError)
  })

  it('rejects a duplicate ignoring case and accents', () => {
    store.create({ phrase: 'Reunião', replacement: null })
    expect(() => store.create({ phrase: 'reuniao', replacement: 'meeting' })).toThrow(ValidationError)
  })

  it('names the duplicate word in the error', () => {
    store.create({ phrase: 'btw', replacement: 'by the way' })
    expect(() => store.create({ phrase: 'BTW', replacement: null })).toThrow('"BTW" is already in your dictionary')
  })
})

describe('editing words', () => {
  it('updates the phrase, replacement and updated time', () => {
    const { id } = store.create({ phrase: 'btw', replacement: null })
    time += 60_000
    expect(store.update(id, { phrase: 'btw', replacement: 'by the way' })).toMatchObject({
      replacement: 'by the way',
      updatedAt: '2026-11-10T10:01:00.000Z'
    })
  })

  it('rejects an update that collides with another word', () => {
    store.create({ phrase: 'Claude', replacement: null })
    const { id } = store.create({ phrase: 'Cloud', replacement: null })
    expect(() => store.update(id, { phrase: 'claude', replacement: null })).toThrow(ValidationError)
  })

  it('keeps the original when an update is rejected', () => {
    store.create({ phrase: 'Claude', replacement: null })
    const { id } = store.create({ phrase: 'Cloud', replacement: null })
    expect(() => store.update(id, { phrase: 'claude', replacement: null })).toThrow(ValidationError)
    expect(store.list().map((entry) => entry.phrase)).toEqual(['Claude', 'Cloud'])
  })

  it('throws when the word does not exist', () => {
    expect(() => store.update(99, { phrase: 'x', replacement: null })).toThrow('Dictionary entry 99 not found')
  })

  it('removes a word', () => {
    const { id } = store.create({ phrase: 'Claude', replacement: null })
    store.remove(id)
    expect(store.list()).toEqual([])
  })
})

describe('listing words', () => {
  it('lists alphabetically ignoring case', () => {
    store.create({ phrase: 'supabase', replacement: null })
    store.create({ phrase: 'Claude', replacement: null })
    expect(store.list().map((entry) => entry.phrase)).toEqual(['Claude', 'supabase'])
  })

  it('sorts accented words with their plain letters', () => {
    store.create({ phrase: 'zebra', replacement: null })
    store.create({ phrase: 'Éder', replacement: null })
    expect(store.list().map((entry) => entry.phrase)).toEqual(['Éder', 'zebra'])
  })

  it('reports an existing phrase ignoring case and accents', () => {
    store.create({ phrase: 'Reunião', replacement: null })
    expect(store.hasPhrase('REUNIAO')).toBe(true)
  })
})
