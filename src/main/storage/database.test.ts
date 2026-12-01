import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from './database'

const OLD_QUESTIONS_TABLE = `CREATE TABLE practice_questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  set_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  position INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`

const OLD_SETS_TABLE = `CREATE TABLE practice_sets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,
  language TEXT NOT NULL,
  context TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
)`

let directory: string | null = null

function columnsOf(db: Db, table: string): string[] {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as unknown as Array<{ name: string }>
  return rows.map((row) => row.name)
}

function oldDatabaseFile(): string {
  directory = mkdtempSync(join(tmpdir(), 'transcriptor-db-'))
  const file = join(directory, 'old.db')
  const old = new DatabaseSync(file)
  old.exec(OLD_QUESTIONS_TABLE)
  old.exec(OLD_SETS_TABLE)
  old.prepare("INSERT INTO practice_sets (name, kind, language, context, created_at, updated_at) VALUES ('Old set', 'interview', 'pt', '', 'x', 'x')").run()
  old.prepare("INSERT INTO practice_questions (set_id, text, position, created_at, updated_at) VALUES (1, 'Old question', 0, 'x', 'x')").run()
  old.close()
  return file
}

afterEach(() => {
  if (directory !== null) rmSync(directory, { recursive: true, force: true })
  directory = null
})

describe('creating the practice tables', () => {
  it('creates the document and link tables', () => {
    const db = openDatabase(':memory:')
    expect([columnsOf(db, 'practice_documents'), columnsOf(db, 'practice_set_documents')]).toEqual([
      ['id', 'name', 'content', 'created_at', 'updated_at'],
      ['set_id', 'document_id']
    ])
  })

  it('gives a new database the evaluator instructions column', () => {
    expect(columnsOf(openDatabase(':memory:'), 'practice_sets')).toContain('evaluator_instructions')
  })

  it('gives a new database the target column', () => {
    expect(columnsOf(openDatabase(':memory:'), 'practice_questions')).toContain('target_seconds')
  })
})

describe('upgrading an existing database', () => {
  it('adds the target column to a questions table without it and keeps the rows', () => {
    const db = openDatabase(oldDatabaseFile())
    const row = db.prepare('SELECT text, target_seconds FROM practice_questions').get() as unknown as { text: string; target_seconds: number | null }
    db.close()
    expect([row.text, row.target_seconds]).toEqual(['Old question', null])
  })

  it('adds the evaluator instructions column to a sets table without it and keeps the rows', () => {
    const db = openDatabase(oldDatabaseFile())
    const row = db.prepare('SELECT name, evaluator_instructions FROM practice_sets').get() as unknown as { name: string; evaluator_instructions: string | null }
    db.close()
    expect([row.name, row.evaluator_instructions]).toEqual(['Old set', null])
  })

  it('opens an upgraded database again without adding the column twice', () => {
    const file = oldDatabaseFile()
    openDatabase(file).close()
    const db = openDatabase(file)
    const columns = columnsOf(db, 'practice_questions')
    db.close()
    expect(columns.filter((name) => name === 'target_seconds')).toHaveLength(1)
  })
})
