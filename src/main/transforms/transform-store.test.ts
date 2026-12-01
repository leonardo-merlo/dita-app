import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../storage/database'
import { ValidationError } from '../personalization/validation'
import { POLISH_PROMPT, TransformStore } from './transform-store'

let time = Date.parse('2026-11-11T10:00:00.000Z')
let db: Db
let store: TransformStore

beforeEach(() => {
  time = Date.parse('2026-11-11T10:00:00.000Z')
  db = openDatabase(':memory:')
  store = new TransformStore(db, () => new Date(time))
})

describe('adding transforms', () => {
  it('creates a transform', () => {
    expect(store.create({ name: 'Shorter', prompt: 'Make it shorter.', shortcut: 2 })).toMatchObject({
      name: 'Shorter',
      prompt: 'Make it shorter.',
      shortcut: 2,
      source: 'manual'
    })
  })

  it('records the import source', () => {
    expect(store.create({ name: 'Boss', prompt: 'Rewrite.', shortcut: null }, 'wispr-import').source).toBe('wispr-import')
  })

  it('rejects a duplicate name ignoring case and accents', () => {
    store.create({ name: 'Revisão', prompt: 'a', shortcut: null })
    expect(() => store.create({ name: 'revisao', prompt: 'b', shortcut: null })).toThrow('"revisao" is already a transform')
  })

  it('rejects a shortcut used by another transform', () => {
    store.create({ name: 'One', prompt: 'a', shortcut: 3 })
    expect(() => store.create({ name: 'Two', prompt: 'b', shortcut: 3 })).toThrow('Ctrl+Alt+3 is already used by another transform')
  })

  it('allows many transforms without a shortcut', () => {
    store.create({ name: 'One', prompt: 'a', shortcut: null })
    store.create({ name: 'Two', prompt: 'b', shortcut: null })
    expect(store.list()).toHaveLength(2)
  })
})

describe('listing and finding', () => {
  it('lists by shortcut, then transforms without a shortcut by name', () => {
    store.create({ name: 'Zeta', prompt: 'a', shortcut: null })
    store.create({ name: 'Alpha', prompt: 'b', shortcut: null })
    store.create({ name: 'Nine', prompt: 'c', shortcut: 9 })
    store.create({ name: 'Two', prompt: 'd', shortcut: 2 })
    expect(store.list().map((transform) => transform.name)).toEqual(['Two', 'Nine', 'Alpha', 'Zeta'])
  })

  it('finds a transform by shortcut', () => {
    store.create({ name: 'Two', prompt: 'd', shortcut: 2 })
    expect(store.findByShortcut(2)?.name).toBe('Two')
  })

  it('returns null for an unused shortcut', () => {
    expect(store.findByShortcut(4)).toBeNull()
  })

  it('checks names ignoring case', () => {
    store.create({ name: 'Email Tone', prompt: 'd', shortcut: null })
    expect(store.hasName('email tone')).toBe(true)
  })
})

describe('editing and removing', () => {
  it('updates a transform and its timestamp', () => {
    const created = store.create({ name: 'One', prompt: 'a', shortcut: null })
    time += 60_000
    expect(store.update(created.id, { name: 'One', prompt: 'b', shortcut: 5 })).toMatchObject({
      prompt: 'b',
      shortcut: 5,
      updatedAt: '2026-11-11T10:01:00.000Z'
    })
  })

  it('keeps its own shortcut when updated', () => {
    const created = store.create({ name: 'One', prompt: 'a', shortcut: 4 })
    expect(store.update(created.id, { name: 'One!', prompt: 'a', shortcut: 4 }).name).toBe('One!')
  })

  it('throws for an unknown id', () => {
    expect(() => store.update(99, { name: 'One', prompt: 'a', shortcut: null })).toThrow('Transform 99 not found')
  })

  it('removes a transform', () => {
    const created = store.create({ name: 'One', prompt: 'a', shortcut: null })
    store.remove(created.id)
    expect(store.list()).toEqual([])
  })

  it('rejects updating to a shortcut used by another transform', () => {
    store.create({ name: 'One', prompt: 'a', shortcut: 3 })
    const two = store.create({ name: 'Two', prompt: 'b', shortcut: null })
    expect(() => store.update(two.id, { name: 'Two', prompt: 'b', shortcut: 3 })).toThrow('Ctrl+Alt+3 is already used by another transform')
  })

  it('rejects updating to a name used by another transform', () => {
    const one = store.create({ name: 'One', prompt: 'a', shortcut: null })
    store.create({ name: 'Two', prompt: 'b', shortcut: null })
    expect(() => store.update(one.id, { name: 'two', prompt: 'a', shortcut: null })).toThrow('"two" is already a transform')
  })

  it('rejects invalid input on update', () => {
    const created = store.create({ name: 'One', prompt: 'a', shortcut: null })
    expect(() => store.update(created.id, { name: '', prompt: 'a' })).toThrow(ValidationError)
  })
})

describe('default Polish transform', () => {
  it('creates Polish on Ctrl+Alt+1 the first time', () => {
    store.seedDefaults()
    expect(store.list()).toMatchObject([{ name: 'Polish', prompt: POLISH_PROMPT, shortcut: 1, source: 'default' }])
  })

  it('does not create Polish twice', () => {
    store.seedDefaults()
    store.seedDefaults()
    expect(store.list()).toHaveLength(1)
  })

  it('does not bring Polish back after it was deleted', () => {
    store.seedDefaults()
    store.remove(store.list()[0]?.id ?? 0)
    new TransformStore(db, () => new Date(time)).seedDefaults()
    expect(store.list()).toEqual([])
  })

  it('leaves the shortcut empty when Ctrl+Alt+1 is taken', () => {
    store.create({ name: 'Mine', prompt: 'a', shortcut: 1 })
    store.seedDefaults()
    expect(store.list().find((transform) => transform.name === 'Polish')?.shortcut).toBeNull()
  })

  it('skips Polish when a transform with that name exists', () => {
    store.create({ name: 'polish', prompt: 'mine', shortcut: null })
    store.seedDefaults()
    expect(store.list().map((transform) => transform.prompt)).toEqual(['mine'])
  })
})
