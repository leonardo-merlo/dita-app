import { shortcutLabel, type Transform, type TransformInput, type TransformSource } from '@shared/types'
import type { Db } from '../storage/database'
import { normalizeKey } from '../personalization/normalize'
import { ValidationError, isUniqueViolation } from '../personalization/validation'
import { validateTransformInput } from './transform-validation'

export const POLISH_PROMPT =
  "Polish this text: make it more concise, keep the author's tone, reword for clarity, reorder for readability, and add structure (paragraphs or lists) where it helps reading."

const SEEDED_KEY = 'transformsSeeded'

interface TransformRow {
  id: number
  name: string
  prompt: string
  shortcut: number | null
  source: TransformSource
  created_at: string
  updated_at: string
}

function toTransform(row: TransformRow): Transform {
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    shortcut: row.shortcut,
    source: row.source,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

export class TransformStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date
  ) {}

  list(): Transform[] {
    const rows = this.db
      .prepare('SELECT * FROM transforms ORDER BY shortcut IS NULL, shortcut, name_key, id')
      .all() as unknown as TransformRow[]
    return rows.map(toTransform)
  }

  findByShortcut(shortcut: number): Transform | null {
    const row = this.db.prepare('SELECT * FROM transforms WHERE shortcut = ?').get(shortcut) as TransformRow | undefined
    return row ? toTransform(row) : null
  }

  hasName(name: string): boolean {
    return this.db.prepare('SELECT 1 FROM transforms WHERE name_key = ?').get(normalizeKey(name)) !== undefined
  }

  create(input: unknown, source: TransformSource = 'manual'): Transform {
    const transform = validateTransformInput(input)
    const timestamp = this.now().toISOString()
    try {
      const result = this.db
        .prepare(
          'INSERT INTO transforms (name, name_key, prompt, shortcut, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
        .run(transform.name, normalizeKey(transform.name), transform.prompt, transform.shortcut, source, timestamp, timestamp)
      return this.require(Number(result.lastInsertRowid))
    } catch (error) {
      throw this.duplicateOr(error, transform)
    }
  }

  update(id: number, input: unknown): Transform {
    const transform = validateTransformInput(input)
    this.require(id)
    try {
      this.db
        .prepare('UPDATE transforms SET name = ?, name_key = ?, prompt = ?, shortcut = ?, updated_at = ? WHERE id = ?')
        .run(transform.name, normalizeKey(transform.name), transform.prompt, transform.shortcut, this.now().toISOString(), id)
    } catch (error) {
      throw this.duplicateOr(error, transform)
    }
    return this.require(id)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM transforms WHERE id = ?').run(id)
  }

  seedDefaults(): void {
    if (this.db.prepare('SELECT 1 FROM settings WHERE key = ?').get(SEEDED_KEY) !== undefined) return
    this.db.exec('SAVEPOINT transforms_seed')
    try {
      if (!this.hasName('Polish')) {
        const shortcut = this.findByShortcut(1) === null ? 1 : null
        this.create({ name: 'Polish', prompt: POLISH_PROMPT, shortcut }, 'default')
      }
      this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(SEEDED_KEY, 'true')
      this.db.exec('RELEASE transforms_seed')
    } catch (error) {
      this.db.exec('ROLLBACK TO transforms_seed')
      this.db.exec('RELEASE transforms_seed')
      throw error
    }
  }

  private duplicateOr(error: unknown, transform: TransformInput): unknown {
    if (!isUniqueViolation(error)) return error
    if (error instanceof Error && error.message.includes('transforms.shortcut') && transform.shortcut !== null) {
      return new ValidationError(`${shortcutLabel(transform.shortcut)} is already used by another transform`)
    }
    return new ValidationError(`"${transform.name}" is already a transform`)
  }

  private require(id: number): Transform {
    const row = this.db.prepare('SELECT * FROM transforms WHERE id = ?').get(id) as TransformRow | undefined
    if (!row) throw new Error(`Transform ${id} not found`)
    return toTransform(row)
  }
}
