import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '@shared/types'
import { openDatabase, type Db } from './database'
import { SettingsStore, type Encryptor } from './settings-store'

const fakeEncryptor: Encryptor = {
  encrypt: (plain) => `enc:${[...plain].reverse().join('')}`,
  decrypt: (cipher) => [...cipher.slice(4)].reverse().join('')
}

let db: Db
let store: SettingsStore

beforeEach(() => {
  db = openDatabase(':memory:')
  store = new SettingsStore(db, fakeEncryptor)
})

describe('app settings', () => {
  it('returns defaults when nothing is stored', () => {
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('persists a partial update', () => {
    store.update({ language: 'en', retentionDays: 30 })
    expect(new SettingsStore(db, fakeEncryptor).get()).toMatchObject({ language: 'en', retentionDays: 30 })
  })

  it('ignores unknown keys', () => {
    store.update({ language: 'en', unknownKey: 1 } as never)
    expect(Object.keys(store.get())).toEqual(Object.keys(DEFAULT_SETTINGS))
  })
})

describe('Groq API key', () => {
  it('stores the key encrypted', () => {
    store.setApiKey('gsk_secret')
    const row = db.prepare("SELECT value FROM settings WHERE key = 'groqApiKey'").get() as { value: string }
    expect(row.value).not.toContain('gsk_secret')
  })

  it('returns the decrypted key', () => {
    store.setApiKey('gsk_secret')
    expect(store.getApiKey()).toBe('gsk_secret')
  })

  it('clears the key', () => {
    store.setApiKey('gsk_secret')
    store.setApiKey(null)
    expect(store.view().hasApiKey).toBe(false)
  })
})

describe('corrupt stored data', () => {
  it('keeps the default when a stored value is not valid JSON', () => {
    db.prepare("INSERT INTO settings (key, value) VALUES ('language', '{broken')").run()
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('returns null when the key cannot be decrypted', () => {
    const failing: Encryptor = {
      encrypt: fakeEncryptor.encrypt,
      decrypt: () => {
        throw new Error('cannot decrypt')
      }
    }
    const failingStore = new SettingsStore(db, failing)
    failingStore.setApiKey('gsk_secret')
    expect(failingStore.getApiKey()).toBeNull()
    expect(failingStore.view().hasApiKey).toBe(true)
  })

  it('reports why the key cannot be decrypted', () => {
    const reported: unknown[] = []
    const failingStore = new SettingsStore(db, failingEncryptor('cannot decrypt'), (error) => reported.push(error))
    failingStore.setApiKey('gsk_secret')
    failingStore.getApiKey()
    expect(reported.map((error) => (error as Error).message)).toEqual(['cannot decrypt'])
  })

  it('reports the same decryption failure only once', () => {
    const reported: unknown[] = []
    const failingStore = new SettingsStore(db, failingEncryptor('cannot decrypt'), (error) => reported.push(error))
    failingStore.setApiKey('gsk_secret')
    failingStore.getApiKey()
    failingStore.getApiKey()
    expect(reported).toHaveLength(1)
  })
})

function failingEncryptor(message: string): Encryptor {
  return {
    encrypt: fakeEncryptor.encrypt,
    decrypt: () => {
      throw new Error(message)
    }
  }
}

describe('settings validation', () => {
  it('drops an invalid value from an update', () => {
    store.update({ holdHotkey: 'ctrl-q', retentionDays: 0 } as never)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('ignores a non-object update', () => {
    store.update('nope' as never)
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })

  it('falls back to the default when a stored value is invalid', () => {
    db.prepare("INSERT INTO settings (key, value) VALUES ('retentionDays', '1.5')").run()
    db.prepare("INSERT INTO settings (key, value) VALUES ('holdHotkey', '\"ctrl-q\"')").run()
    expect(store.get()).toEqual(DEFAULT_SETTINGS)
  })
})

describe('writing style', () => {
  it('defaults to casual', () => {
    expect(store.get().style).toBe('casual')
  })

  it('falls back to casual for the removed neutral style', () => {
    db.prepare("INSERT INTO settings (key, value) VALUES ('style', '\"neutral\"')").run()
    expect(store.get().style).toBe('casual')
  })

  it('persists a chosen style', () => {
    store.update({ style: 'veryCasual' })
    expect(new SettingsStore(db, fakeEncryptor).get().style).toBe('veryCasual')
  })

  it('joins an outer transaction so a rollback discards the update', () => {
    db.exec('BEGIN')
    store.update({ style: 'formal' })
    db.exec('ROLLBACK')
    expect(store.get().style).toBe('casual')
  })
})
