import type { CoachMessageRole, PersonalCoach, PersonalCoachInput, PersonalCoachMessage } from '@shared/coaches'
import type { Db } from '../storage/database'

const SEEDED_FLAG = 'personalCoachesSeeded'

interface CoachRow {
  id: number
  name: string
  method: string
  focus: string
  created_at: string
  updated_at: string
}

interface MessageRow {
  id: number
  coach_id: number
  role: string
  text: string
  created_at: string
}

const COACH_COLUMNS = 'id, name, method, focus, created_at, updated_at'
const MESSAGE_COLUMNS = 'id, coach_id, role, text, created_at'

function toCoach(row: CoachRow): PersonalCoach {
  return { id: row.id, name: row.name, method: row.method, focus: row.focus, createdAt: row.created_at, updatedAt: row.updated_at }
}

function toMessage(row: MessageRow): PersonalCoachMessage {
  return { id: row.id, coachId: row.coach_id, role: row.role as CoachMessageRole, text: row.text, createdAt: row.created_at }
}

export interface NewCoachMessage {
  role: CoachMessageRole
  text: string
  createdAt: string
}

export class PersonalCoachStore {
  constructor(private readonly db: Db) {}

  list(): PersonalCoach[] {
    const rows = this.db.prepare(`SELECT ${COACH_COLUMNS} FROM personal_coaches ORDER BY id`).all() as unknown as CoachRow[]
    return rows.map(toCoach)
  }

  count(): number {
    const row = this.db.prepare('SELECT COUNT(*) AS count FROM personal_coaches').get() as unknown as { count: number }
    return row.count
  }

  get(id: number): PersonalCoach | null {
    const row = this.db.prepare(`SELECT ${COACH_COLUMNS} FROM personal_coaches WHERE id = ?`).get(id) as unknown as CoachRow | undefined
    return row ? toCoach(row) : null
  }

  insert(input: PersonalCoachInput, nowIso: string): PersonalCoach {
    const result = this.db
      .prepare('INSERT INTO personal_coaches (name, method, focus, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(input.name, input.method, input.focus, nowIso, nowIso)
    return { ...input, id: Number(result.lastInsertRowid), createdAt: nowIso, updatedAt: nowIso }
  }

  update(id: number, input: PersonalCoachInput, nowIso: string): PersonalCoach | null {
    const result = this.db
      .prepare('UPDATE personal_coaches SET name = ?, method = ?, focus = ?, updated_at = ? WHERE id = ?')
      .run(input.name, input.method, input.focus, nowIso, id)
    return Number(result.changes) === 0 ? null : this.get(id)
  }

  delete(id: number): void {
    this.inTransaction(() => {
      this.db.prepare('DELETE FROM personal_coach_messages WHERE coach_id = ?').run(id)
      this.db.prepare('DELETE FROM practice_set_coaches WHERE coach_id = ?').run(id)
      this.db.prepare('DELETE FROM personal_coaches WHERE id = ?').run(id)
    })
  }

  /** Inserts the seed coach the first time only: once the flag is set, a deleted seed is not recreated. */
  seedOnce(input: PersonalCoachInput, nowIso: string): void {
    this.inTransaction(() => {
      const seeded = this.db.prepare('SELECT 1 FROM settings WHERE key = ?').get(SEEDED_FLAG) !== undefined
      if (seeded) return
      if (this.count() === 0) this.insert(input, nowIso)
      this.db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(SEEDED_FLAG, 'true')
    })
  }

  listMessages(coachId: number): PersonalCoachMessage[] {
    const rows = this.db
      .prepare(`SELECT ${MESSAGE_COLUMNS} FROM personal_coach_messages WHERE coach_id = ? ORDER BY id`)
      .all(coachId) as unknown as MessageRow[]
    return rows.map(toMessage)
  }

  /** Saves the user's message and the coach's reply together, so a failed reply never leaves half a turn. */
  insertTurn(coachId: number, messages: NewCoachMessage[]): PersonalCoachMessage[] {
    return this.inTransaction(() => {
      const insert = this.db.prepare('INSERT INTO personal_coach_messages (coach_id, role, text, created_at) VALUES (?, ?, ?, ?)')
      return messages.map((message) => {
        const result = insert.run(coachId, message.role, message.text, message.createdAt)
        return { id: Number(result.lastInsertRowid), coachId, ...message }
      })
    })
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
