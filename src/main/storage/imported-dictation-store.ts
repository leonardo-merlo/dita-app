import { countWords } from '@shared/text'
import type { Db } from './database'

export type ImportSource = 'wispr'

export interface ImportedDictationInput {
  source: ImportSource
  externalId: string
  createdAt: string
  durationMs: number
  rawText: string
  finalText: string
}

export class ImportedDictationStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => Date
  ) {}

  insert(input: ImportedDictationInput): void {
    this.db
      .prepare(
        `INSERT OR IGNORE INTO imported_dictations
           (source, external_id, created_at, duration_ms, word_count, raw_text, final_text, imported_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.source,
        input.externalId,
        input.createdAt,
        input.durationMs,
        countWords(input.finalText),
        input.rawText,
        input.finalText,
        this.now().toISOString()
      )
  }

  externalIds(source: ImportSource): Set<string> {
    const rows = this.db.prepare('SELECT external_id FROM imported_dictations WHERE source = ?').all(source) as unknown as Array<{
      external_id: string
    }>
    return new Set(rows.map((row) => row.external_id))
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS total FROM imported_dictations').get() as { total: number }
    return row.total
  }
}
