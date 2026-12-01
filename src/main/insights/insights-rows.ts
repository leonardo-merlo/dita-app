import type { Db } from '../storage/database'
import type { TextRow } from './speech-patterns'
import type { UsageRow } from './usage-stats'

export const DICTATION_ROWS_SQL = `
  SELECT created_at, duration_ms, word_count, raw_text, final_text FROM dictations WHERE status = 'done'
  UNION ALL
  SELECT created_at, duration_ms, word_count, raw_text, final_text FROM imported_dictations`

export function readUsageRows(db: Db): UsageRow[] {
  const rows = db.prepare(`SELECT created_at, duration_ms, word_count FROM (${DICTATION_ROWS_SQL}) ORDER BY created_at`).all() as unknown as Array<{
    created_at: string
    duration_ms: number
    word_count: number
  }>
  return rows.map((row) => ({ createdAt: row.created_at, durationMs: row.duration_ms, wordCount: row.word_count }))
}

export function readTextRows(db: Db, fromIso: string | null, toIso: string): TextRow[] {
  const rows = db
    .prepare(`SELECT raw_text, final_text FROM (${DICTATION_ROWS_SQL}) WHERE (? IS NULL OR created_at >= ?) AND created_at < ? ORDER BY created_at`)
    .all(fromIso, fromIso, toIso) as unknown as Array<{ raw_text: string | null; final_text: string | null }>
  return rows.map((row) => ({ rawText: row.raw_text ?? row.final_text ?? '', finalText: row.final_text ?? row.raw_text ?? '' }))
}

export function countImported(db: Db): number {
  const row = db.prepare('SELECT COUNT(*) AS total FROM imported_dictations').get() as unknown as { total: number }
  return row.total
}
