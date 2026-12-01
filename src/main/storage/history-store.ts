import type { SQLInputValue } from 'node:sqlite'
import type { DictationRecord, DictationStatus, Engine } from '@shared/types'
import type { Db } from './database'

interface DictationRow {
  id: number
  created_at: string
  duration_ms: number
  audio_path: string | null
  raw_text: string | null
  final_text: string | null
  engine: Engine | null
  status: DictationStatus
  error: string | null
  word_count: number
}

export type DictationPatch = Partial<Omit<DictationRecord, 'id' | 'createdAt'>>

const COLUMN_BY_FIELD: Record<keyof DictationPatch, string> = {
  durationMs: 'duration_ms',
  audioPath: 'audio_path',
  rawText: 'raw_text',
  finalText: 'final_text',
  engine: 'engine',
  status: 'status',
  error: 'error',
  wordCount: 'word_count'
}

function toRecord(row: DictationRow): DictationRecord {
  return {
    id: row.id,
    createdAt: row.created_at,
    durationMs: row.duration_ms,
    audioPath: row.audio_path,
    rawText: row.raw_text,
    finalText: row.final_text,
    engine: row.engine,
    status: row.status,
    error: row.error,
    wordCount: row.word_count
  }
}

export class HistoryStore {
  constructor(private readonly db: Db) {}

  create(input: { createdAt: string; durationMs: number }): DictationRecord {
    const result = this.db
      .prepare("INSERT INTO dictations (created_at, duration_ms, status) VALUES (?, ?, 'recorded')")
      .run(input.createdAt, input.durationMs)
    return this.require(Number(result.lastInsertRowid))
  }

  update(id: number, patch: DictationPatch): DictationRecord {
    const entries = Object.entries(patch).filter(([, value]) => value !== undefined) as Array<
      [keyof DictationPatch, SQLInputValue]
    >
    if (entries.length > 0) {
      const assignments = entries.map(([field]) => `${COLUMN_BY_FIELD[field]} = @${field}`).join(', ')
      this.db.prepare(`UPDATE dictations SET ${assignments} WHERE id = @id`).run({
        ...Object.fromEntries(entries),
        id
      })
    }
    return this.require(id)
  }

  get(id: number): DictationRecord | null {
    const row = this.db.prepare('SELECT * FROM dictations WHERE id = ?').get(id) as DictationRow | undefined
    return row ? toRecord(row) : null
  }

  list(query: string, limit = 500): DictationRecord[] {
    const term = query.trim()
    const pattern = `%${term.replace(/[\\%_]/g, '\\$&')}%`
    const rows = this.db
      .prepare(
        `SELECT * FROM dictations
         WHERE (? = '' OR final_text LIKE ? ESCAPE '\\' OR raw_text LIKE ? ESCAPE '\\')
         ORDER BY created_at DESC, id DESC
         LIMIT ?`
      )
      .all(term, pattern, pattern, limit) as unknown as DictationRow[]
    return rows.map(toRecord)
  }

  listWithAudioBefore(cutoffIso: string): DictationRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM dictations WHERE audio_path IS NOT NULL AND created_at < ?')
      .all(cutoffIso) as unknown as DictationRow[]
    return rows.map(toRecord)
  }

  remove(id: number): void {
    this.db.prepare('DELETE FROM dictations WHERE id = ?').run(id)
  }

  private require(id: number): DictationRecord {
    const record = this.get(id)
    if (!record) throw new Error(`Dictation ${id} not found`)
    return record
  }
}
