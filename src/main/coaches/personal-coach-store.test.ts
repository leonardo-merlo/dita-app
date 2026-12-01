import { beforeEach, describe, expect, it } from 'vitest'
import type { PersonalCoachInput } from '@shared/coaches'
import { openDatabase, type Db } from '../storage/database'
import { PersonalCoachStore } from './personal-coach-store'

const NOW = '2026-11-18T12:00:00.000Z'
const LATER = '2026-11-19T12:00:00.000Z'
const SEED: PersonalCoachInput = { name: 'Seed coach', focus: 'Voice', method: 'You are the seed coach.' }

let db: Db
let store: PersonalCoachStore

function coach(name: string): PersonalCoachInput {
  return { name, focus: 'Stories', method: `You are ${name}.` }
}

beforeEach(() => {
  db = openDatabase(':memory:')
  store = new PersonalCoachStore(db)
})

describe('storing coaches', () => {
  it('reads back a created coach', () => {
    const created = store.insert(coach('Story coach'), NOW)
    expect(store.get(created.id)).toEqual(created)
  })

  it('lists coaches in creation order', () => {
    store.insert(coach('First'), NOW)
    store.insert(coach('Second'), NOW)
    expect(store.list().map((item) => item.name)).toEqual(['First', 'Second'])
  })

  it('updates the fields and the updated date', () => {
    const created = store.insert(coach('Story coach'), NOW)
    expect(store.update(created.id, coach('Interview coach'), LATER)).toMatchObject({ name: 'Interview coach', createdAt: NOW, updatedAt: LATER })
  })

  it('returns null when updating an unknown coach', () => {
    expect(store.update(999, coach('Nobody'), NOW)).toBeNull()
  })
})

describe('deleting coaches', () => {
  it('removes the coach', () => {
    const created = store.insert(coach('Story coach'), NOW)
    store.delete(created.id)
    expect(store.get(created.id)).toBeNull()
  })

  it('removes its messages and keeps the messages of other coaches', () => {
    const removed = store.insert(coach('Removed'), NOW)
    const kept = store.insert(coach('Kept'), NOW)
    store.insertTurn(removed.id, [{ role: 'user', text: 'oi', createdAt: NOW }])
    store.insertTurn(kept.id, [{ role: 'user', text: 'olá', createdAt: NOW }])
    store.delete(removed.id)
    expect(store.listMessages(removed.id)).toEqual([])
    expect(store.listMessages(kept.id).map((message) => message.text)).toEqual(['olá'])
  })
})

describe('storing messages', () => {
  it('saves a turn in order with ids and roles', () => {
    const created = store.insert(coach('Story coach'), NOW)
    store.insertTurn(created.id, [
      { role: 'user', text: 'How do I start?', createdAt: NOW },
      { role: 'coach', text: 'Pause first.', createdAt: LATER }
    ])
    expect(store.listMessages(created.id).map((message) => [message.role, message.text])).toEqual([
      ['user', 'How do I start?'],
      ['coach', 'Pause first.']
    ])
  })
})

describe('seeding the first coach', () => {
  it('creates the seed on an empty database', () => {
    store.seedOnce(SEED, NOW)
    expect(store.list().map((item) => item.name)).toEqual(['Seed coach'])
  })

  it('does not create the seed twice', () => {
    store.seedOnce(SEED, NOW)
    store.seedOnce(SEED, LATER)
    expect(store.count()).toBe(1)
  })

  it('does not recreate the seed after the user deletes it', () => {
    store.seedOnce(SEED, NOW)
    store.delete(store.list()[0]?.id ?? 0)
    new PersonalCoachStore(db).seedOnce(SEED, LATER)
    expect(store.count()).toBe(0)
  })

  it('skips the seed when coaches already exist', () => {
    store.insert(coach('Mine'), NOW)
    store.seedOnce(SEED, NOW)
    expect(store.list().map((item) => item.name)).toEqual(['Mine'])
  })
})
