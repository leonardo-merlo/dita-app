import { DEFAULT_SETTINGS, type AppSettings, type SettingsView } from '@shared/types'
import type { Db } from './database'
import { isValidSetting, sanitizeSettingsPatch } from './sanitize-settings'

export interface Encryptor {
  encrypt(plain: string): string
  decrypt(cipher: string): string
}

const API_KEY_ROW = 'groqApiKey'

export class SettingsStore {
  private lastDecryptError: string | null = null

  constructor(
    private readonly db: Db,
    private readonly encryptor: Encryptor,
    private readonly onDecryptError: (error: unknown) => void = () => undefined
  ) {}

  get(): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM settings WHERE key != ?').all(API_KEY_ROW) as unknown as Array<{
      key: string
      value: string
    }>
    const settings: AppSettings = { ...DEFAULT_SETTINGS, fillerWords: [...DEFAULT_SETTINGS.fillerWords] }
    for (const row of rows) {
      let value: unknown
      try {
        value = JSON.parse(row.value)
      } catch {
        continue
      }
      if (isValidSetting(row.key, value)) {
        Object.assign(settings, { [row.key]: value })
      }
    }
    return settings
  }

  update(patch: unknown): AppSettings {
    const valid = sanitizeSettingsPatch(patch)
    const upsert = this.db.prepare(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
    )
    this.db.exec('SAVEPOINT settings_update')
    try {
      for (const [key, value] of Object.entries(valid)) {
        upsert.run(key, JSON.stringify(value))
      }
      this.db.exec('RELEASE settings_update')
    } catch (error) {
      this.db.exec('ROLLBACK TO settings_update')
      this.db.exec('RELEASE settings_update')
      throw error
    }
    return this.get()
  }

  setApiKey(key: string | null): void {
    if (!key) {
      this.db.prepare('DELETE FROM settings WHERE key = ?').run(API_KEY_ROW)
      return
    }
    this.db
      .prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(API_KEY_ROW, this.encryptor.encrypt(key))
  }

  getApiKey(): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(API_KEY_ROW) as
      | { value: string }
      | undefined
    if (!row) return null
    try {
      const key = this.encryptor.decrypt(row.value)
      this.lastDecryptError = null
      return key
    } catch (error) {
      // The key is read on every dictation, so the same failure is reported once, not every time.
      const message = error instanceof Error ? error.message : String(error)
      if (message !== this.lastDecryptError) {
        this.lastDecryptError = message
        this.onDecryptError(error)
      }
      return null
    }
  }

  private hasApiKeyRow(): boolean {
    return this.db.prepare('SELECT 1 FROM settings WHERE key = ?').get(API_KEY_ROW) !== undefined
  }

  view(): SettingsView {
    return { settings: this.get(), hasApiKey: this.hasApiKeyRow() }
  }
}
