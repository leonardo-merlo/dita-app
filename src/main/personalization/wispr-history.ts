import type { DatabaseSync } from 'node:sqlite'
import type { WisprHistoryPreview } from '@shared/types'
import type { ImportedDictationInput } from '../storage/imported-dictation-store'

export interface WisprHistoryRow {
  id: string
  timestamp: unknown
  duration: unknown
  asrText: unknown
  formattedText: unknown
}

export interface WisprHistoryPlan {
  entries: ImportedDictationInput[]
  importedCount: number
  skippedCount: number
}

const WISPR_TIMESTAMP = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s*(Z|[+-]\d{2}:\d{2})$/

export function parseWisprTimestamp(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = WISPR_TIMESTAMP.exec(value.trim())
  if (!match) return null
  const date = new Date(`${match[1]}T${match[2]}${match[3]}`)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function readWisprHistory(db: DatabaseSync): WisprHistoryRow[] | null {
  try {
    return db
      .prepare(
        `SELECT CAST(transcriptEntityId AS TEXT) AS id, timestamp, duration, asrText, formattedText
         FROM History WHERE status IN ('formatted', 'raw_transcript') ORDER BY timestamp`
      )
      .all() as unknown as WisprHistoryRow[]
  } catch {
    // A missing table or column means the Dictation history group is not offered.
    return null
  }
}

function textOf(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function durationMsOf(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value * 1000) : 0
}

export function planWisprHistory(rows: WisprHistoryRow[], importedIds: Set<string>): WisprHistoryPlan {
  const plan: WisprHistoryPlan = { entries: [], importedCount: 0, skippedCount: 0 }
  for (const row of rows) {
    const createdAt = parseWisprTimestamp(row.timestamp)
    const raw = textOf(row.asrText)
    const final = textOf(row.formattedText)
    if (createdAt === null || (raw === '' && final === '')) {
      plan.skippedCount += 1
    } else if (importedIds.has(row.id)) {
      plan.importedCount += 1
    } else {
      plan.entries.push({
        source: 'wispr',
        externalId: row.id,
        createdAt,
        durationMs: durationMsOf(row.duration),
        rawText: raw || final,
        finalText: final || raw
      })
    }
  }
  plan.entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return plan
}

export function historyPreview(plan: WisprHistoryPlan): WisprHistoryPreview {
  return {
    newCount: plan.entries.length,
    importedCount: plan.importedCount,
    skippedCount: plan.skippedCount,
    firstAt: plan.entries[0]?.createdAt ?? null,
    lastAt: plan.entries.at(-1)?.createdAt ?? null
  }
}
