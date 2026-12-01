import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type * as NodeSqlite from 'node:sqlite'

// Playwright's loader cannot resolve a static import of node:sqlite, so load it at runtime.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof NodeSqlite

export interface FakeWisprRow {
  id: string
  phrase: string
  replacement: string | null
  isSnippet: boolean
  isDeleted?: boolean
}

export interface FakeWisprHistoryRow {
  id: string
  timestamp: string
  status: string
  asrText: string | null
  formattedText: string | null
  duration: number | null
}

/** Test support: writes a minimal Wispr Flow data folder (Dictionary, optional UserContext and History, config.json). */
export function createFakeWisprData(
  directory: string,
  rows: FakeWisprRow[],
  otherStyle: string | null,
  options: { wal?: boolean; polishPromptsJson?: string; history?: FakeWisprHistoryRow[] } = {}
): void {
  mkdirSync(directory, { recursive: true })
  const db = new DatabaseSync(join(directory, 'flow.sqlite'))
  if (options.wal) db.exec('PRAGMA journal_mode = WAL')
  db.exec(
    'CREATE TABLE "Dictionary" (`id` VARCHAR(36) NOT NULL PRIMARY KEY, `phrase` VARCHAR(255) NOT NULL, `replacement` VARCHAR(255), `isDeleted` TINYINT(1) NOT NULL DEFAULT 0, `isSnippet` TINYINT(1) NOT NULL DEFAULT 0)'
  )
  const insert = db.prepare('INSERT INTO Dictionary (id, phrase, replacement, isDeleted, isSnippet) VALUES (?, ?, ?, ?, ?)')
  for (const row of rows) insert.run(row.id, row.phrase, row.replacement, row.isDeleted ? 1 : 0, row.isSnippet ? 1 : 0)
  if (options.polishPromptsJson !== undefined) {
    db.exec('CREATE TABLE `UserContext` (`id` INTEGER PRIMARY KEY, `writingSamples` TEXT DEFAULT NULL, `polishPrompts` TEXT DEFAULT NULL, `modifiedAt` DATETIME NOT NULL)')
    db.prepare('INSERT INTO UserContext (id, polishPrompts, modifiedAt) VALUES (1, ?, ?)').run(options.polishPromptsJson, '2026-08-01 00:00:00.000 +00:00')
  }
  if (options.history !== undefined) {
    db.exec(
      'CREATE TABLE `History` (`transcriptEntityId` VARCHAR(36) NOT NULL UNIQUE PRIMARY KEY, `asrText` TEXT, `formattedText` TEXT, `timestamp` DATETIME, `status` VARCHAR(255), `duration` FLOAT)'
    )
    const insertHistory = db.prepare('INSERT INTO History (transcriptEntityId, asrText, formattedText, timestamp, status, duration) VALUES (?, ?, ?, ?, ?, ?)')
    for (const item of options.history) insertHistory.run(item.id, item.asrText, item.formattedText, item.timestamp, item.status, item.duration)
  }
  db.close()
  if (otherStyle !== null) {
    writeFileSync(join(directory, 'config.json'), JSON.stringify({ prefs: { user: { personalizationStyles: { other: otherStyle } } } }))
  }
}
