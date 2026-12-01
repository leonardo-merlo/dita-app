import type { CoachFocus, CoachReview, CoachReviewListItem, CoachStats, FocusKind, FocusStatus } from '@shared/types'
import type { Db } from '../storage/database'

export type NewCoachReview = Omit<CoachReview, 'id'>
export type NewCoachFocus = Omit<CoachFocus, 'id' | 'finalValue' | 'status'>

type StoredAnswer = Pick<CoachReview, 'summary' | 'progress' | 'suggestions' | 'alternatives' | 'tips' | 'focusOptions'>

interface ReviewRow {
  id: number
  created_at: string
  window_start: string
  window_end: string
  language: string
  model: string
  stats_json: string
  review_json: string
}

interface FocusRow {
  id: number
  review_id: number | null
  kind: string
  expression: string | null
  title: string
  baseline: number
  target_percent: number | null
  started_at: string
  ends_at: string
  final_value: number | null
  status: string
}

const REVIEW_COLUMNS = 'id, created_at, window_start, window_end, language, model, stats_json, review_json'
const FOCUS_COLUMNS = 'id, review_id, kind, expression, title, baseline, target_percent, started_at, ends_at, final_value, status'

function toReview(row: ReviewRow): CoachReview {
  const answer = JSON.parse(row.review_json) as StoredAnswer
  return {
    id: row.id,
    createdAt: row.created_at,
    windowStart: row.window_start,
    windowEnd: row.window_end,
    language: row.language,
    model: row.model,
    stats: JSON.parse(row.stats_json) as CoachStats,
    summary: answer.summary,
    progress: answer.progress,
    suggestions: answer.suggestions,
    alternatives: answer.alternatives,
    tips: answer.tips,
    focusOptions: answer.focusOptions
  }
}

function toFocus(row: FocusRow): CoachFocus {
  return {
    id: row.id,
    reviewId: row.review_id,
    kind: row.kind as FocusKind,
    expression: row.expression,
    title: row.title,
    baseline: row.baseline,
    targetPercent: row.target_percent,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    finalValue: row.final_value,
    status: row.status as FocusStatus
  }
}

export class CoachStore {
  constructor(private readonly db: Db) {}

  insertReview(input: NewCoachReview): CoachReview {
    const answer: StoredAnswer = {
      summary: input.summary,
      progress: input.progress,
      suggestions: input.suggestions,
      alternatives: input.alternatives,
      tips: input.tips,
      focusOptions: input.focusOptions
    }
    const result = this.db
      .prepare('INSERT INTO coach_reviews (created_at, window_start, window_end, language, model, stats_json, review_json) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(input.createdAt, input.windowStart, input.windowEnd, input.language, input.model, JSON.stringify(input.stats), JSON.stringify(answer))
    return { ...input, id: Number(result.lastInsertRowid) }
  }

  getReview(id: number): CoachReview | null {
    const row = this.db.prepare(`SELECT ${REVIEW_COLUMNS} FROM coach_reviews WHERE id = ?`).get(id) as unknown as ReviewRow | undefined
    return row ? toReview(row) : null
  }

  latestReview(): CoachReview | null {
    const row = this.db.prepare(`SELECT ${REVIEW_COLUMNS} FROM coach_reviews ORDER BY id DESC LIMIT 1`).get() as unknown as ReviewRow | undefined
    return row ? toReview(row) : null
  }

  previousStats(id: number): CoachStats | null {
    const row = this.db.prepare('SELECT stats_json FROM coach_reviews WHERE id < ? ORDER BY id DESC LIMIT 1').get(id) as unknown as
      | { stats_json: string }
      | undefined
    return row ? (JSON.parse(row.stats_json) as CoachStats) : null
  }

  listReviews(): CoachReviewListItem[] {
    const rows = this.db.prepare('SELECT id, created_at, review_json FROM coach_reviews ORDER BY id DESC').all() as unknown as Array<
      Pick<ReviewRow, 'id' | 'created_at' | 'review_json'>
    >
    return rows.map((row) => ({ id: row.id, createdAt: row.created_at, summary: (JSON.parse(row.review_json) as StoredAnswer).summary }))
  }

  deleteReview(id: number): void {
    this.db.exec('BEGIN')
    try {
      this.db.prepare('UPDATE coach_focuses SET review_id = NULL WHERE review_id = ?').run(id)
      this.db.prepare('DELETE FROM coach_reviews WHERE id = ?').run(id)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  insertFocus(input: NewCoachFocus): CoachFocus {
    const result = this.db
      .prepare(
        `INSERT INTO coach_focuses (review_id, kind, expression, title, baseline, target_percent, started_at, ends_at, final_value, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 'active')`
      )
      .run(input.reviewId, input.kind, input.expression, input.title, input.baseline, input.targetPercent, input.startedAt, input.endsAt)
    return { ...input, id: Number(result.lastInsertRowid), finalValue: null, status: 'active' }
  }

  activeFocus(): CoachFocus | null {
    const row = this.db.prepare(`SELECT ${FOCUS_COLUMNS} FROM coach_focuses WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get() as unknown as
      | FocusRow
      | undefined
    return row ? toFocus(row) : null
  }

  latestFocus(): CoachFocus | null {
    const row = this.db.prepare(`SELECT ${FOCUS_COLUMNS} FROM coach_focuses ORDER BY id DESC LIMIT 1`).get() as unknown as FocusRow | undefined
    return row ? toFocus(row) : null
  }

  getFocus(id: number): CoachFocus | null {
    const row = this.db.prepare(`SELECT ${FOCUS_COLUMNS} FROM coach_focuses WHERE id = ?`).get(id) as unknown as FocusRow | undefined
    return row ? toFocus(row) : null
  }

  closeFocus(id: number, status: Exclude<FocusStatus, 'active'>, finalValue: number | null): void {
    this.db.prepare("UPDATE coach_focuses SET status = ?, final_value = ? WHERE id = ? AND status = 'active'").run(status, finalValue, id)
  }

  replaceFocus(activeId: number, finalValue: number | null, input: NewCoachFocus): CoachFocus {
    this.db.exec('BEGIN')
    try {
      this.closeFocus(activeId, 'replaced', finalValue)
      const focus = this.insertFocus(input)
      this.db.exec('COMMIT')
      return focus
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  setFocusTarget(id: number, targetPercent: number | null): void {
    this.db.prepare('UPDATE coach_focuses SET target_percent = ? WHERE id = ?').run(targetPercent, id)
  }
}
