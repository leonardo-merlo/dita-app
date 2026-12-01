import type { DictionaryEntry, PersonalizationSource } from '@shared/types'
import type { Db } from '../storage/database'
import { normalizeKey } from './normalize'
import { ValidationError, isUniqueViolation, validateDictionaryInput } from './validation'

interface DictionaryRow {
  id: number
  phrase: string
  replacement: string | null
  source: PersonalizationSource
  created_at: string
  updated_at: string
}

function toEntry(row: DictionaryRow): DictionaryEntry {
  return {
    id: row.id,
    phrase: row.phrase,
    replacement: row.replacement,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class DictionaryStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date
  ) {}

  list(): DictionaryEntry[] {
    const rows = this.db
      .prepare('SELECT * FROM dictionary_entries ORDER BY phrase_key, id')
      .all() as unknown as DictionaryRow[]
    return rows.map(toEntry)
  }

  hasPhrase(phrase: string): boolean {
    return this.db.prepare('SELECT 1 FROM dictionary_entries WHERE phrase_key = ?').get(normalizeKey(phrase)) !== undefined
  }

  create(input: unknown, source: PersonalizationSource = 'manual'): DictionaryEntry {
    const { phrase, replacement } = validateDictionaryInput(input)
    const timestamp = this.now().toISOString()
    try {
      const result = this.db
        .prepare(
          'INSERT INTO dictionary_entries (phrase, phrase_key, replacement, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(phrase, normalizeKey(phrase), replacement, source, timestamp, timestamp)
      return this.require(Number(result.lastInsertRowid))
    } catch (error) {
      throw this.duplicateOr(error, phrase)
    }
  }

  update(id: number, input: unknown): DictionaryEntry {
    const { phrase, replacement } = validateDictionaryInput(input)
    this.require(id)
    try {
      this.db
        .prepare('UPDATE dictionary_entries SET phrase = ?, phrase_key = ?, replacement = ?, updated_at = ? WHERE id = ?')
        .run(phrase, normalizeKey(phrase), replacement, this.now().toISOString(), id)
    } catch (error) {
      throw this.duplicateOr(error, phrase)
    }
    return this.require(id)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM dictionary_entries WHERE id = ?').run(id)
  }

  private duplicateOr(error: unknown, phrase: string): unknown {
    return isUniqueViolation(error) ? new ValidationError(`"${phrase}" is already in your dictionary`) : error
  }

  private require(id: number): DictionaryEntry {
    const row = this.db.prepare('SELECT * FROM dictionary_entries WHERE id = ?').get(id) as DictionaryRow | undefined
    if (!row) throw new Error(`Dictionary entry ${id} not found`)
    return toEntry(row)
  }
}
