import type { PersonalizationSource, Snippet } from '@shared/types'
import type { Db } from '../storage/database'
import { normalizeKey } from './normalize'
import { ValidationError, isUniqueViolation, validateSnippetInput } from './validation'

interface SnippetRow {
  id: number
  trigger_phrase: string
  expansion: string
  source: PersonalizationSource
  created_at: string
  updated_at: string
}

function toSnippet(row: SnippetRow): Snippet {
  return {
    id: row.id,
    trigger: row.trigger_phrase,
    expansion: row.expansion,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class SnippetStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date
  ) {}

  list(): Snippet[] {
    const rows = this.db
      .prepare('SELECT * FROM snippets ORDER BY trigger_key, id')
      .all() as unknown as SnippetRow[]
    return rows.map(toSnippet)
  }

  hasTrigger(trigger: string): boolean {
    return this.db.prepare('SELECT 1 FROM snippets WHERE trigger_key = ?').get(normalizeKey(trigger)) !== undefined
  }

  create(input: unknown, source: PersonalizationSource = 'manual'): Snippet {
    const { trigger, expansion } = validateSnippetInput(input)
    const timestamp = this.now().toISOString()
    try {
      const result = this.db
        .prepare(
          'INSERT INTO snippets (trigger_phrase, trigger_key, expansion, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
        )
        .run(trigger, normalizeKey(trigger), expansion, source, timestamp, timestamp)
      return this.require(Number(result.lastInsertRowid))
    } catch (error) {
      throw this.duplicateOr(error, trigger)
    }
  }

  update(id: number, input: unknown): Snippet {
    const { trigger, expansion } = validateSnippetInput(input)
    this.require(id)
    try {
      this.db
        .prepare('UPDATE snippets SET trigger_phrase = ?, trigger_key = ?, expansion = ?, updated_at = ? WHERE id = ?')
        .run(trigger, normalizeKey(trigger), expansion, this.now().toISOString(), id)
    } catch (error) {
      throw this.duplicateOr(error, trigger)
    }
    return this.require(id)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM snippets WHERE id = ?').run(id)
  }

  private duplicateOr(error: unknown, trigger: string): unknown {
    return isUniqueViolation(error) ? new ValidationError(`"${trigger}" is already a snippet`) : error
  }

  private require(id: number): Snippet {
    const row = this.db.prepare('SELECT * FROM snippets WHERE id = ?').get(id) as SnippetRow | undefined
    if (!row) throw new Error(`Snippet ${id} not found`)
    return toSnippet(row)
  }
}
