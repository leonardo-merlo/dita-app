import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../storage/database'
import { SnippetStore } from './snippet-store'
import { ValidationError } from './validation'

let time = Date.parse('2026-11-10T10:00:00.000Z')
let store: SnippetStore

beforeEach(() => {
  time = Date.parse('2026-11-10T10:00:00.000Z')
  store = new SnippetStore(openDatabase(':memory:'), () => new Date(time))
})

describe('adding snippets', () => {
  it('creates a snippet', () => {
    expect(store.create({ trigger: 'my email address', expansion: 'alex@example.com' })).toMatchObject({
      trigger: 'my email address',
      expansion: 'alex@example.com',
      source: 'manual'
    })
  })

  it('records the import source', () => {
    expect(store.create({ trigger: 'sig', expansion: 'Alex' }, 'wispr-import').source).toBe('wispr-import')
  })

  it('rejects malformed input', () => {
    expect(() => store.create(null)).toThrow(ValidationError)
  })

  it('rejects a duplicate trigger ignoring case and punctuation', () => {
    store.create({ trigger: 'my email address', expansion: 'a' })
    expect(() => store.create({ trigger: 'My, email address', expansion: 'b' })).toThrow(ValidationError)
  })

  it('names the duplicate trigger in the error', () => {
    store.create({ trigger: 'plan first', expansion: 'a' })
    expect(() => store.create({ trigger: 'Plan First', expansion: 'b' })).toThrow('"Plan First" is already a snippet')
  })
})

describe('editing snippets', () => {
  it('updates the expansion and updated time', () => {
    const { id } = store.create({ trigger: 'sig', expansion: 'Alex' })
    time += 60_000
    expect(store.update(id, { trigger: 'sig', expansion: 'Alex Doe' })).toMatchObject({
      expansion: 'Alex Doe',
      updatedAt: '2026-11-10T10:01:00.000Z'
    })
  })

  it('rejects an update that collides with another trigger', () => {
    store.create({ trigger: 'sig', expansion: 'a' })
    const { id } = store.create({ trigger: 'addr', expansion: 'b' })
    expect(() => store.update(id, { trigger: 'SIG', expansion: 'b' })).toThrow(ValidationError)
  })

  it('keeps the original when an update is rejected', () => {
    store.create({ trigger: 'sig', expansion: 'a' })
    const { id } = store.create({ trigger: 'addr', expansion: 'b' })
    expect(() => store.update(id, { trigger: 'sig', expansion: 'b' })).toThrow(ValidationError)
    expect(store.list().map((snippet) => snippet.trigger)).toEqual(['addr', 'sig'])
  })

  it('throws when the snippet does not exist', () => {
    expect(() => store.update(99, { trigger: 'x', expansion: 'y' })).toThrow('Snippet 99 not found')
  })

  it('removes a snippet', () => {
    const { id } = store.create({ trigger: 'sig', expansion: 'Alex' })
    store.remove(id)
    expect(store.list()).toEqual([])
  })
})

describe('listing snippets', () => {
  it('lists alphabetically by trigger', () => {
    store.create({ trigger: 'plan first', expansion: 'a' })
    store.create({ trigger: 'Learn easy', expansion: 'b' })
    expect(store.list().map((snippet) => snippet.trigger)).toEqual(['Learn easy', 'plan first'])
  })

  it('reports an existing trigger', () => {
    store.create({ trigger: 'my email address', expansion: 'a' })
    expect(store.hasTrigger('MY EMAIL ADDRESS')).toBe(true)
  })
})
