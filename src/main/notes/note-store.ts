import type { NoteDetail, NoteListItem, NoteSegment, NoteSpeaker, NoteSummary } from '@shared/notes'
import type { Db } from '../storage/database'

export interface NewSegment {
  startedMs: number
  speaker: NoteSpeaker
  text: string
}

interface NoteRow {
  id: number
  title: string
  started_at: string
  ended_at: string | null
  duration_ms: number
  summary: string | null
  action_items_json: string | null
}

interface SegmentRow {
  id: number
  note_id: number
  started_ms: number
  speaker: NoteSpeaker
  text: string
}

function toListItem(row: NoteRow): NoteListItem {
  return { id: row.id, title: row.title, createdAt: row.started_at, endedAt: row.ended_at, durationMs: row.duration_ms }
}

function toSegment(row: SegmentRow): NoteSegment {
  return { id: row.id, noteId: row.note_id, startedMs: row.started_ms, speaker: row.speaker, text: row.text }
}

function toSummary(row: NoteRow): NoteSummary | null {
  if (row.summary === null) return null
  return { summary: row.summary, actionItems: row.action_items_json ? (JSON.parse(row.action_items_json) as string[]) : [] }
}

export class NoteStore {
  constructor(private readonly db: Db) {}

  create(title: string, startedAt: string): NoteListItem {
    const result = this.db.prepare('INSERT INTO notes (title, started_at, duration_ms) VALUES (?, ?, 0)').run(title, startedAt)
    return { id: Number(result.lastInsertRowid), title, createdAt: startedAt, endedAt: null, durationMs: 0 }
  }

  addSegment(noteId: number, segment: NewSegment): NoteSegment {
    const result = this.db
      .prepare('INSERT INTO note_segments (note_id, started_ms, speaker, text) VALUES (?, ?, ?, ?)')
      .run(noteId, segment.startedMs, segment.speaker, segment.text)
    return { id: Number(result.lastInsertRowid), noteId, ...segment }
  }

  finish(id: number, endedAt: string, durationMs: number): void {
    this.db.prepare('UPDATE notes SET ended_at = ?, duration_ms = ? WHERE id = ?').run(endedAt, durationMs, id)
  }

  rename(id: number, title: string): void {
    this.db.prepare('UPDATE notes SET title = ? WHERE id = ?').run(title, id)
  }

  setSummary(id: number, summary: NoteSummary): void {
    this.db.prepare('UPDATE notes SET summary = ?, action_items_json = ? WHERE id = ?').run(summary.summary, JSON.stringify(summary.actionItems), id)
  }

  list(): NoteListItem[] {
    const rows = this.db.prepare('SELECT * FROM notes ORDER BY started_at DESC, id DESC').all() as unknown as NoteRow[]
    return rows.map(toListItem)
  }

  get(id: number): NoteDetail | null {
    const row = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as unknown as NoteRow | undefined
    if (!row) return null
    return { ...toListItem(row), summary: toSummary(row), segments: this.segments(id) }
  }

  segments(noteId: number): NoteSegment[] {
    const rows = this.db
      .prepare('SELECT * FROM note_segments WHERE note_id = ? ORDER BY started_ms, id')
      .all(noteId) as unknown as SegmentRow[]
    return rows.map(toSegment)
  }

  /** Notes left open by a crash or a forced quit, with the end of their last segment as their length. */
  unfinished(): Array<{ id: number; startedAt: string; lastSegmentMs: number }> {
    const rows = this.db
      .prepare(
        `SELECT notes.id AS id, notes.started_at AS started_at, COALESCE(MAX(note_segments.started_ms), 0) AS last_ms
         FROM notes LEFT JOIN note_segments ON note_segments.note_id = notes.id
         WHERE notes.ended_at IS NULL GROUP BY notes.id`
      )
      .all() as unknown as Array<{ id: number; started_at: string; last_ms: number }>
    return rows.map((row) => ({ id: row.id, startedAt: row.started_at, lastSegmentMs: row.last_ms }))
  }

  remove(id: number): void {
    this.db.exec('BEGIN')
    try {
      this.db.prepare('DELETE FROM note_segments WHERE note_id = ?').run(id)
      this.db.prepare('DELETE FROM notes WHERE id = ?').run(id)
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
}
