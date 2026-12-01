import type {
  AttemptStatus,
  PracticeAttempt,
  PracticeCoachRef,
  PracticeComment,
  PracticeDirection,
  PracticeDocument,
  PracticeDocumentInput,
  PracticeFeedback,
  PracticeKind,
  PracticeLanguage,
  PracticeQuestion,
  PracticeSet,
  PracticeSetInput,
  VoiceMetrics
} from '@shared/types'
import type { Db } from '../storage/database'

export interface NewAttempt {
  questionId: number
  dictationId: number | null
  createdAt: string
  answerText: string
  durationMs: number
  voice: VoiceMetrics
}

export interface NewComment {
  coachId: number
  coachName: string
  text: string
  createdAt: string
}

interface CommentRow {
  id: number
  attempt_id: number
  coach_id: number
  coach_name: string
  text: string
  created_at: string
}

const COMMENT_COLUMNS = 'id, attempt_id, coach_id, coach_name, text, created_at'

interface SetRow {
  id: number
  name: string
  kind: string
  language: string
  context: string
  evaluator_instructions: string | null
  created_at: string
  updated_at: string
}

interface QuestionRow {
  id: number
  set_id: number
  text: string
  position: number
  target_seconds: number | null
  created_at: string
  updated_at: string
}

interface AttemptRow {
  id: number
  question_id: number
  dictation_id: number | null
  created_at: string
  answer_text: string
  duration_ms: number
  voice_json: string
  status: string
  score: number | null
  feedback_json: string | null
  model: string | null
  error: string | null
}

const SET_COLUMNS = 'id, name, kind, language, context, evaluator_instructions, created_at, updated_at'
const QUESTION_COLUMNS = 'id, set_id, text, position, target_seconds, created_at, updated_at'
const ATTEMPT_COLUMNS = 'id, question_id, dictation_id, created_at, answer_text, duration_ms, voice_json, status, score, feedback_json, model, error'

interface DocumentRow {
  id: number
  name: string
  content: string
  created_at: string
  updated_at: string
}

const DOCUMENT_COLUMNS = 'id, name, content, created_at, updated_at'

function nullIfEmpty(value: string): string | null {
  return value === '' ? null : value
}

function toSet(row: SetRow, coachIds: number[]): PracticeSet {
  return {
    id: row.id,
    name: row.name,
    kind: row.kind as PracticeKind,
    language: row.language as PracticeLanguage,
    context: row.context,
    evaluatorInstructions: row.evaluator_instructions ?? '',
    coachIds,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toComment(row: CommentRow): PracticeComment {
  return { id: row.id, attemptId: row.attempt_id, coachId: row.coach_id, coachName: row.coach_name, text: row.text, createdAt: row.created_at }
}

function toQuestion(row: QuestionRow): PracticeQuestion {
  return {
    id: row.id,
    setId: row.set_id,
    text: row.text,
    position: row.position,
    targetSeconds: row.target_seconds,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

type StoredFeedback = Omit<PracticeFeedback, 'direction'> & { direction?: PracticeDirection | null }

function feedbackOf(json: string): PracticeFeedback {
  const stored = JSON.parse(json) as StoredFeedback
  return { ...stored, direction: stored.direction ?? null }
}

function toAttempt(row: AttemptRow, comments: PracticeComment[]): PracticeAttempt {
  return {
    id: row.id,
    questionId: row.question_id,
    dictationId: row.dictation_id,
    createdAt: row.created_at,
    answerText: row.answer_text,
    durationMs: row.duration_ms,
    voice: JSON.parse(row.voice_json) as VoiceMetrics,
    status: row.status as AttemptStatus,
    score: row.score,
    feedback: row.feedback_json === null ? null : feedbackOf(row.feedback_json),
    model: row.model,
    error: row.error,
    comments,
    commenting: false
  }
}

export class PracticeStore {
  constructor(private readonly db: Db) {}

  listSets(): PracticeSet[] {
    const rows = this.db.prepare(`SELECT ${SET_COLUMNS} FROM practice_sets ORDER BY id`).all() as unknown as SetRow[]
    return rows.map((row) => toSet(row, this.coachIdsOf(row.id)))
  }

  getSet(id: number): PracticeSet | null {
    const row = this.db.prepare(`SELECT ${SET_COLUMNS} FROM practice_sets WHERE id = ?`).get(id) as unknown as SetRow | undefined
    return row ? toSet(row, this.coachIdsOf(row.id)) : null
  }

  insertSet(input: PracticeSetInput, nowIso: string): PracticeSet {
    const id = this.inTransaction(() => {
      const result = this.db
        .prepare('INSERT INTO practice_sets (name, kind, language, context, evaluator_instructions, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(input.name, input.kind, input.language, input.context, nullIfEmpty(input.evaluatorInstructions), nowIso, nowIso)
      const setId = Number(result.lastInsertRowid)
      this.linkCoaches(setId, input.coachIds)
      return setId
    })
    return { ...input, id, coachIds: this.coachIdsOf(id), createdAt: nowIso, updatedAt: nowIso }
  }

  updateSet(id: number, input: PracticeSetInput, nowIso: string): PracticeSet | null {
    const changed = this.inTransaction(() => {
      const result = this.db
        .prepare('UPDATE practice_sets SET name = ?, kind = ?, language = ?, context = ?, evaluator_instructions = ?, updated_at = ? WHERE id = ?')
        .run(input.name, input.kind, input.language, input.context, nullIfEmpty(input.evaluatorInstructions), nowIso, id)
      if (Number(result.changes) === 0) return false
      this.db.prepare('DELETE FROM practice_set_coaches WHERE set_id = ?').run(id)
      this.linkCoaches(id, input.coachIds)
      return true
    })
    return changed ? this.getSet(id) : null
  }

  deleteSet(id: number): void {
    this.inTransaction(() => {
      this.db
        .prepare(
          'DELETE FROM practice_attempt_comments WHERE attempt_id IN (SELECT id FROM practice_attempts WHERE question_id IN (SELECT id FROM practice_questions WHERE set_id = ?))'
        )
        .run(id)
      this.db.prepare('DELETE FROM practice_attempts WHERE question_id IN (SELECT id FROM practice_questions WHERE set_id = ?)').run(id)
      this.db.prepare('DELETE FROM practice_questions WHERE set_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_set_documents WHERE set_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_set_coaches WHERE set_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_sets WHERE id = ?').run(id)
    })
  }

  /** The coaches linked to a set that still exist, by id. */
  listSetCoaches(setId: number): PracticeCoachRef[] {
    const rows = this.db
      .prepare('SELECT id, name FROM personal_coaches WHERE id IN (SELECT coach_id FROM practice_set_coaches WHERE set_id = ?) ORDER BY id')
      .all(setId) as unknown as PracticeCoachRef[]
    return rows.map((row) => ({ id: row.id, name: row.name }))
  }

  listQuestions(setId: number): PracticeQuestion[] {
    const rows = this.db
      .prepare(`SELECT ${QUESTION_COLUMNS} FROM practice_questions WHERE set_id = ? ORDER BY position, id`)
      .all(setId) as unknown as QuestionRow[]
    return rows.map(toQuestion)
  }

  countQuestions(setId: number): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM practice_questions WHERE set_id = ?').get(setId) as unknown as { count: number }
    return row.count
  }

  getQuestion(id: number): PracticeQuestion | null {
    const row = this.db.prepare(`SELECT ${QUESTION_COLUMNS} FROM practice_questions WHERE id = ?`).get(id) as unknown as QuestionRow | undefined
    return row ? toQuestion(row) : null
  }

  insertQuestion(setId: number, text: string, targetSeconds: number | null, nowIso: string): PracticeQuestion {
    const row = this.db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM practice_questions WHERE set_id = ?').get(setId) as unknown as {
      next: number
    }
    const result = this.db
      .prepare('INSERT INTO practice_questions (set_id, text, position, target_seconds, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(setId, text, row.next, targetSeconds, nowIso, nowIso)
    return { id: Number(result.lastInsertRowid), setId, text, position: row.next, targetSeconds, createdAt: nowIso, updatedAt: nowIso }
  }

  updateQuestion(id: number, text: string, targetSeconds: number | null, nowIso: string): PracticeQuestion | null {
    const result = this.db
      .prepare('UPDATE practice_questions SET text = ?, target_seconds = ?, updated_at = ? WHERE id = ?')
      .run(text, targetSeconds, nowIso, id)
    return Number(result.changes) === 0 ? null : this.getQuestion(id)
  }

  deleteQuestion(id: number): void {
    this.inTransaction(() => {
      this.db.prepare('DELETE FROM practice_attempt_comments WHERE attempt_id IN (SELECT id FROM practice_attempts WHERE question_id = ?)').run(id)
      this.db.prepare('DELETE FROM practice_attempts WHERE question_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_questions WHERE id = ?').run(id)
    })
  }

  insertAttempt(input: NewAttempt): PracticeAttempt {
    const result = this.db
      .prepare(
        `INSERT INTO practice_attempts (question_id, dictation_id, created_at, answer_text, duration_ms, voice_json, status)
         VALUES (?, ?, ?, ?, ?, ?, 'scoring')`
      )
      .run(input.questionId, input.dictationId, input.createdAt, input.answerText, input.durationMs, JSON.stringify(input.voice))
    return {
      ...input,
      id: Number(result.lastInsertRowid),
      status: 'scoring',
      score: null,
      feedback: null,
      model: null,
      error: null,
      comments: [],
      commenting: false
    }
  }

  getAttempt(id: number): PracticeAttempt | null {
    const row = this.db.prepare(`SELECT ${ATTEMPT_COLUMNS} FROM practice_attempts WHERE id = ?`).get(id) as unknown as AttemptRow | undefined
    return row ? toAttempt(row, this.listComments(row.id)) : null
  }

  listAttempts(questionId: number): PracticeAttempt[] {
    const rows = this.db
      .prepare(`SELECT ${ATTEMPT_COLUMNS} FROM practice_attempts WHERE question_id = ? ORDER BY created_at DESC, id DESC`)
      .all(questionId) as unknown as AttemptRow[]
    return rows.map((row) => toAttempt(row, this.listComments(row.id)))
  }

  markScoring(id: number): void {
    this.db.prepare("UPDATE practice_attempts SET status = 'scoring', error = NULL WHERE id = ?").run(id)
  }

  markDone(id: number, score: number, feedback: PracticeFeedback, model: string): void {
    this.db
      .prepare("UPDATE practice_attempts SET status = 'done', score = ?, feedback_json = ?, model = ?, error = NULL WHERE id = ?")
      .run(score, JSON.stringify(feedback), model, id)
  }

  markFailed(id: number, error: string, model: string | null): void {
    this.db.prepare("UPDATE practice_attempts SET status = 'failed', error = ?, model = ? WHERE id = ?").run(error, model, id)
  }

  deleteAttempt(id: number): void {
    this.inTransaction(() => {
      this.db.prepare('DELETE FROM practice_attempt_comments WHERE attempt_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_attempts WHERE id = ?').run(id)
    })
  }

  listComments(attemptId: number): PracticeComment[] {
    const rows = this.db
      .prepare(`SELECT ${COMMENT_COLUMNS} FROM practice_attempt_comments WHERE attempt_id = ? ORDER BY id`)
      .all(attemptId) as unknown as CommentRow[]
    return rows.map(toComment)
  }

  deleteComments(attemptId: number): void {
    this.db.prepare('DELETE FROM practice_attempt_comments WHERE attempt_id = ?').run(attemptId)
  }

  /** Swaps the comments of an attempt for new ones; does nothing once the attempt was deleted. */
  replaceComments(attemptId: number, comments: NewComment[]): void {
    this.inTransaction(() => {
      if (this.db.prepare('SELECT 1 FROM practice_attempts WHERE id = ?').get(attemptId) === undefined) return
      this.db.prepare('DELETE FROM practice_attempt_comments WHERE attempt_id = ?').run(attemptId)
      const insert = this.db.prepare('INSERT INTO practice_attempt_comments (attempt_id, coach_id, coach_name, text, created_at) VALUES (?, ?, ?, ?, ?)')
      for (const comment of comments) insert.run(attemptId, comment.coachId, comment.coachName, comment.text, comment.createdAt)
    })
  }

  failInterrupted(message: string): void {
    this.db.prepare("UPDATE practice_attempts SET status = 'failed', error = ? WHERE status = 'scoring'").run(message)
  }

  listDocuments(): PracticeDocument[] {
    const rows = this.db.prepare(`SELECT ${DOCUMENT_COLUMNS} FROM practice_documents ORDER BY id`).all() as unknown as DocumentRow[]
    return rows.map((row) => this.toDocument(row))
  }

  getDocument(id: number): PracticeDocument | null {
    const row = this.db.prepare(`SELECT ${DOCUMENT_COLUMNS} FROM practice_documents WHERE id = ?`).get(id) as unknown as DocumentRow | undefined
    return row ? this.toDocument(row) : null
  }

  countDocuments(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM practice_documents').get() as unknown as { count: number }
    return row.count
  }

  listSetDocuments(setId: number): PracticeDocument[] {
    const rows = this.db
      .prepare(`SELECT ${DOCUMENT_COLUMNS} FROM practice_documents WHERE id IN (SELECT document_id FROM practice_set_documents WHERE set_id = ?) ORDER BY id`)
      .all(setId) as unknown as DocumentRow[]
    return rows.map((row) => this.toDocument(row))
  }

  insertDocument(input: PracticeDocumentInput, nowIso: string): PracticeDocument {
    const id = this.inTransaction(() => {
      const result = this.db
        .prepare('INSERT INTO practice_documents (name, content, created_at, updated_at) VALUES (?, ?, ?, ?)')
        .run(input.name, input.content, nowIso, nowIso)
      const documentId = Number(result.lastInsertRowid)
      this.linkSets(documentId, input.setIds)
      return documentId
    })
    return { id, name: input.name, content: input.content, setIds: this.setIdsOf(id), createdAt: nowIso, updatedAt: nowIso }
  }

  updateDocument(id: number, input: PracticeDocumentInput, nowIso: string): PracticeDocument | null {
    const changed = this.inTransaction(() => {
      const result = this.db
        .prepare('UPDATE practice_documents SET name = ?, content = ?, updated_at = ? WHERE id = ?')
        .run(input.name, input.content, nowIso, id)
      if (Number(result.changes) === 0) return false
      this.db.prepare('DELETE FROM practice_set_documents WHERE document_id = ?').run(id)
      this.linkSets(id, input.setIds)
      return true
    })
    return changed ? this.getDocument(id) : null
  }

  deleteDocument(id: number): void {
    this.inTransaction(() => {
      this.db.prepare('DELETE FROM practice_set_documents WHERE document_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_documents WHERE id = ?').run(id)
    })
  }

  private linkCoaches(setId: number, coachIds: number[]): void {
    const insert = this.db.prepare('INSERT OR IGNORE INTO practice_set_coaches (set_id, coach_id) SELECT ?, id FROM personal_coaches WHERE id = ?')
    for (const coachId of coachIds) insert.run(setId, coachId)
  }

  private coachIdsOf(setId: number): number[] {
    const rows = this.db
      .prepare('SELECT coach_id FROM practice_set_coaches WHERE set_id = ? ORDER BY coach_id')
      .all(setId) as unknown as Array<{ coach_id: number }>
    return rows.map((row) => row.coach_id)
  }

  private linkSets(documentId: number, setIds: number[]): void {
    const insert = this.db.prepare('INSERT OR IGNORE INTO practice_set_documents (set_id, document_id) VALUES (?, ?)')
    for (const setId of setIds) insert.run(setId, documentId)
  }

  private setIdsOf(documentId: number): number[] {
    const rows = this.db
      .prepare('SELECT set_id FROM practice_set_documents WHERE document_id = ? ORDER BY set_id')
      .all(documentId) as unknown as Array<{ set_id: number }>
    return rows.map((row) => row.set_id)
  }

  private toDocument(row: DocumentRow): PracticeDocument {
    return { id: row.id, name: row.name, content: row.content, setIds: this.setIdsOf(row.id), createdAt: row.created_at, updatedAt: row.updated_at }
  }

  private inTransaction<T>(work: () => T): T {
    this.db.exec('BEGIN')
    try {
      const result = work()
      this.db.exec('COMMIT')
      return result
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}
