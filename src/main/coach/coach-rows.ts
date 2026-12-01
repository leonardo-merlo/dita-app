import { DICTATION_ROWS_SQL } from '../insights/insights-rows'
import type { Db } from '../storage/database'

export interface DatedText {
  createdAt: string
  rawText: string
}

export function readDatedTexts(db: Db, fromIso: string, toIso: string): DatedText[] {
  const rows = db
    .prepare(`SELECT created_at, raw_text, final_text FROM (${DICTATION_ROWS_SQL}) WHERE created_at >= ? AND created_at < ? ORDER BY created_at`)
    .all(fromIso, toIso) as unknown as Array<{ created_at: string; raw_text: string | null; final_text: string | null }>
  return rows.map((row) => ({ createdAt: row.created_at, rawText: row.raw_text ?? row.final_text ?? '' }))
}
