# Phase 4A — Insights Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Insights screen with usage numbers, time saved, streaks, a 12-month heatmap, peak time and speech patterns (filler words, repeated phrases, most used words, cleanup removal, sentence length) for a chosen period, including dictation history imported read-only from Wispr Flow.

**Architecture:** Pure analysis modules in `src/main/insights/` run inside a Node worker thread (electron-vite `?nodeWorker`) that opens `transcriptor.db` read-only, so the main process stays free for the dictation hotkeys. `InsightsService` in the main process owns the worker (timeout, recreation). Wispr history goes into a new `imported_dictations` table through the existing import dialog. The renderer gets one IPC call, `insights:get(period)`.

**Tech Stack:** Electron 45 (Node 24), electron-vite 6, React 19, TypeScript 7 strict, Tailwind 4, built-in `node:sqlite` and `node:worker_threads`, Vitest 5 (inside Electron's Node), Playwright.

**Spec:** `docs/specs/2026-11-11-phase-4-insights-design.md`

---

## Rules for every task

- No new npm packages.
- Run a single test file with `npm test -- <path>`. Full checks: `npm run lint`, `npm test`, `npx electron-vite build`, `npm run test:e2e`.
- `npm run lint` is the TypeScript typecheck. It must pass at the end of every task.
- Tests run with `ELECTRON_RUN_AS_NODE=1`: a tested file must never import `electron` or `uiohook-napi` at runtime (type-only imports are fine).
- Tests: `describe` groups by behavior, test names start with a verb, at most 3 `expect` calls per test.
- Dates in tests that depend on local time are built with the local constructor (`new Date(2026, 10, 11, 12)`), so tests pass in any time zone. 2026-11-11 is a Wednesday.
- `node:sqlite` facts: no `.transaction()` helper (use `BEGIN`/`COMMIT`/`ROLLBACK` or `SAVEPOINT`), `lastInsertRowid` is `number | bigint`, rows come back as plain objects (cast through `unknown`).
- Do not add comments to code you did not change. Reuse the existing UI primitives; no new visual design beyond the spec.
- Never write to any Wispr Flow file. Wispr's `flow.sqlite` is only opened as `file:...?immutable=1` with `readOnly: true`.
- Bash heredocs halve backslashes in regex source: write files with the Write/Edit tools.
- Commit at the end of each task, staging only the files the task touched (by path), on `master`. Never stash, reset or switch branches. Commit message trailer (this overrides any other attribution guidance):

```
Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
```

## File map

```
src/shared/normalize.ts (+ test moved)        foldText, normalizeKey (moved from main/personalization)
src/shared/insights.ts (+ test)               periods, filler-word defaults/validation, typing WPM limits
src/shared/types.ts                           AppSettings + fillerWords/typingWpm, Insights types, Wispr history preview
src/shared/api.ts, ipc-channels.ts            + insights
src/main/personalization/normalize.ts         re-exports from @shared/normalize
src/main/storage/sanitize-settings.ts         + fillerWords, typingWpm validators
src/main/storage/database.ts                  + imported_dictations table
src/main/storage/imported-dictation-store.ts (+ test)
src/main/personalization/wispr-history.ts (+ test)   read/parse/plan Wispr History rows
src/main/personalization/wispr-import.ts      + history group
src/main/personalization/fake-wispr-data.ts   + optional History rows
src/main/insights/
  tokenize.ts (+ test)
  stopwords.ts
  usage-stats.ts (+ test)
  speech-patterns.ts (+ test)
  insights-rows.ts (+ test)
  compute-insights.ts (+ test)
  insights-service.ts (+ test)
  insights-worker.ts
src/main/env.d.ts                             electron-vite/node types (?nodeWorker)
src/main/ipc/register-ipc.ts, src/preload/index.ts, src/main/index.ts   wiring
src/renderer/src/
  App.tsx, components/layout/sidebar.tsx      Insights enabled
  lib/format-insights.ts (+ test)
  lib/format-import-result.ts (+ test)        + history count and detail
  components/import/wispr-import-dialog.tsx   + Dictation history group
  components/insights/insights-screen.tsx
  components/insights/activity-heatmap.tsx
  components/insights/hour-bars.tsx
  components/insights/filler-words-section.tsx
  components/insights/ranked-list.tsx
e2e/insights.spec.ts
```

---

### Task 1: Shared normalize, insights constants and the new settings

**Files:**
- Create: `src/shared/normalize.ts`, `src/shared/insights.ts`, `src/shared/insights.test.ts`
- Modify: `src/main/personalization/normalize.ts`, `src/shared/types.ts`, `src/main/storage/sanitize-settings.ts`, `src/main/storage/sanitize-settings.test.ts`

- [ ] **Step 1: Move `foldText`/`normalizeKey` to shared**

Create `src/shared/normalize.ts` with the exact current content of `src/main/personalization/normalize.ts`:

```ts
const SEPARATORS = /[\s.,;:-]+/g

export function foldText(text: string): string {
  return text.normalize('NFD').replace(/\p{M}+/gu, '').replace(/[‘’]/g, "'").toLowerCase()
}

export function normalizeKey(text: string): string {
  return foldText(text).replace(SEPARATORS, ' ').trim()
}
```

Replace `src/main/personalization/normalize.ts` with:

```ts
export { foldText, normalizeKey } from '@shared/normalize'
```

`src/main/personalization/normalize.test.ts` stays where it is and keeps passing through the re-export.

- [ ] **Step 2: Write the failing tests for `src/shared/insights.ts`**

Create `src/shared/insights.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { DEFAULT_FILLER_WORDS, fillerWordError, isInsightsPeriod, isValidFillerList, isValidTypingWpm } from './insights'

describe('filler word validation', () => {
  it('accepts a new word', () => {
    expect(fillerWordError('pois é', ['tipo'])).toBeNull()
  })

  it('rejects an empty word', () => {
    expect(fillerWordError('   ', [])).toBe('Enter a word or phrase')
  })

  it('rejects a word over 40 characters', () => {
    expect(fillerWordError('a'.repeat(41), [])).toBe('Use at most 40 characters')
  })

  it('rejects a word without letters', () => {
    expect(fillerWordError('123 ?!', [])).toBe('Use at least one letter')
  })

  it('rejects a duplicate ignoring case and accents', () => {
    expect(fillerWordError('NE', ['né'])).toBe('Already in the list')
  })

  it('rejects a word when the list is full', () => {
    const full = Array.from({ length: 50 }, (_, index) => `palavra ${String.fromCharCode(97 + (index % 26))}${index}`)
    expect(fillerWordError('outra', full)).toBe('The list is full (50 words)')
  })
})

describe('filler list setting', () => {
  it('accepts the default list', () => {
    expect(isValidFillerList([...DEFAULT_FILLER_WORDS])).toBe(true)
  })

  it('accepts an empty list', () => {
    expect(isValidFillerList([])).toBe(true)
  })

  it.each([[['tipo', 'Tipo']], [[' tipo']], [['tipo', 3]], ['tipo'], [null]])('rejects %j', (value) => {
    expect(isValidFillerList(value)).toBe(false)
  })
})

describe('typing speed setting', () => {
  it.each([10, 40, 200])('accepts %s', (value) => {
    expect(isValidTypingWpm(value)).toBe(true)
  })

  it.each([9, 201, 40.5, '40', null])('rejects %j', (value) => {
    expect(isValidTypingWpm(value)).toBe(false)
  })
})

describe('periods', () => {
  it('recognizes the four periods', () => {
    expect(['7d', '30d', '12m', 'all'].every(isInsightsPeriod)).toBe(true)
  })

  it('rejects anything else', () => {
    expect([undefined, '1y', 30].some(isInsightsPeriod)).toBe(false)
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npm test -- src/shared/insights.test.ts`
Expected: FAIL, cannot resolve `./insights`.

- [ ] **Step 4: Add the Insights types to `src/shared/types.ts`**

Add after the `TransformTryResult` type at the end of the file:

```ts
export type InsightsPeriod = '7d' | '30d' | '12m' | 'all'

export interface InsightsTotals {
  words: number
  dictations: number
  minutes: number
  wpm: number | null
  savedMinutes: number
}

export interface InsightsStreaks {
  days: number
  weeks: number
}

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4

export interface HeatmapDay {
  date: string
  words: number
  level: HeatmapLevel
  future: boolean
}

export interface PeakTime {
  weekday: number
  hour: number
}

export interface FillerWordStat {
  word: string
  count: number
  per100: number
  previousPer100: number | null
  changePercent: number | null
}

export interface PhraseStat {
  phrase: string
  count: number
}

export interface WordStat {
  word: string
  count: number
}

export interface SpeechPatterns {
  rawWords: number
  fillers: FillerWordStat[]
  phrases: PhraseStat[]
  topWords: WordStat[]
  cleanup: { removedPercent: number | null; removedWords: WordStat[] }
  sentences: { averageWords: number; longPercent: number } | null
}

export interface Insights {
  period: InsightsPeriod
  totals: InsightsTotals
  streaks: InsightsStreaks
  heatmap: HeatmapDay[]
  peak: PeakTime | null
  wordsByHour: number[]
  patterns: SpeechPatterns
  importedCount: number
}

export interface InsightsView {
  insights: Insights
  wisprAvailable: boolean
}

export interface InsightsRequest {
  period: InsightsPeriod
  now: string
  fillerWords: string[]
  typingWpm: number
}
```

`PeakTime.weekday` is 0 for Monday … 6 for Sunday. `HeatmapDay.date` is a local `YYYY-MM-DD`.

- [ ] **Step 5: Create `src/shared/insights.ts`**

```ts
import { normalizeKey } from './normalize'
import type { InsightsPeriod } from './types'

export const INSIGHTS_PERIOD_LABELS: Record<InsightsPeriod, string> = {
  '7d': '7 days',
  '30d': '30 days',
  '12m': '12 months',
  all: 'All time'
}

export const INSIGHTS_PERIODS = Object.keys(INSIGHTS_PERIOD_LABELS) as InsightsPeriod[]

export const DEFAULT_FILLER_WORDS: readonly string[] = [
  'tipo',
  'né',
  'então',
  'aí',
  'basicamente',
  'na verdade',
  'assim',
  'sabe',
  'enfim',
  'meio que'
]

export const MAX_FILLER_WORDS = 50
export const MAX_FILLER_LENGTH = 40
export const DEFAULT_TYPING_WPM = 40
export const MIN_TYPING_WPM = 10
export const MAX_TYPING_WPM = 200

const LETTER = /\p{L}/u

export function isInsightsPeriod(value: unknown): value is InsightsPeriod {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(INSIGHTS_PERIOD_LABELS, value)
}

export function fillerWordError(word: string, list: readonly string[]): string | null {
  const trimmed = word.trim()
  if (trimmed === '') return 'Enter a word or phrase'
  if (trimmed.length > MAX_FILLER_LENGTH) return `Use at most ${MAX_FILLER_LENGTH} characters`
  if (!LETTER.test(trimmed)) return 'Use at least one letter'
  const key = normalizeKey(trimmed)
  if (list.some((item) => normalizeKey(item) === key)) return 'Already in the list'
  if (list.length >= MAX_FILLER_WORDS) return `The list is full (${MAX_FILLER_WORDS} words)`
  return null
}

export function isValidFillerList(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length > MAX_FILLER_WORDS) return false
  const accepted: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || item !== item.trim() || fillerWordError(item, accepted) !== null) return false
    accepted.push(item)
  }
  return true
}

export function isValidTypingWpm(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_TYPING_WPM && value <= MAX_TYPING_WPM
}
```

- [ ] **Step 6: Add the settings**

In `src/shared/types.ts`, add `import { DEFAULT_FILLER_WORDS, DEFAULT_TYPING_WPM } from './insights'` at the top, then extend `AppSettings`:

```ts
  transformModel: string
  fillerWords: string[]
  typingWpm: number
}
```

and `DEFAULT_SETTINGS`:

```ts
  transformModel: 'openai/gpt-oss-120b',
  fillerWords: [...DEFAULT_FILLER_WORDS],
  typingWpm: DEFAULT_TYPING_WPM
}
```

In `src/main/storage/sanitize-settings.ts`, import `isValidFillerList, isValidTypingWpm` from `@shared/insights` and add to `VALIDATORS`:

```ts
  transformModel: isText,
  fillerWords: isValidFillerList,
  typingWpm: isValidTypingWpm
```

- [ ] **Step 7: Add sanitize tests**

Append inside the existing `describe('sanitizeSettingsPatch', ...)` in `src/main/storage/sanitize-settings.test.ts`:

```ts
  it('keeps a valid filler list and typing speed', () => {
    expect(sanitizeSettingsPatch({ fillerWords: ['tipo', 'na verdade'], typingWpm: 55 })).toEqual({
      fillerWords: ['tipo', 'na verdade'],
      typingWpm: 55
    })
  })

  it('drops a filler list with duplicates and an out-of-range typing speed', () => {
    expect(sanitizeSettingsPatch({ fillerWords: ['né', 'ne'], typingWpm: 500 })).toEqual({})
  })
```

- [ ] **Step 8: Run the tests**

Run: `npm test -- src/shared/insights.test.ts src/main/storage src/main/personalization/normalize.test.ts`
Expected: PASS. `settings-store.test.ts` compares against `DEFAULT_SETTINGS`, so it passes with the new keys.

- [ ] **Step 9: Lint and commit**

Run: `npm run lint` (expected: no errors).

```bash
git add src/shared/normalize.ts src/shared/insights.ts src/shared/insights.test.ts src/shared/types.ts src/main/personalization/normalize.ts src/main/storage/sanitize-settings.ts src/main/storage/sanitize-settings.test.ts
git commit -m "feat: add insights settings and shared filler word rules" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: The imported dictations table and store

**Files:**
- Modify: `src/main/storage/database.ts`
- Create: `src/main/storage/imported-dictation-store.ts`, `src/main/storage/imported-dictation-store.test.ts`

- [ ] **Step 1: Write the failing test**

Create `src/main/storage/imported-dictation-store.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from './database'
import { ImportedDictationStore, type ImportedDictationInput } from './imported-dictation-store'

let db: Db
let store: ImportedDictationStore

const INPUT: ImportedDictationInput = {
  source: 'wispr',
  externalId: 'abc',
  createdAt: '2026-11-10T18:25:51.509Z',
  durationMs: 4200,
  rawText: 'tipo bom dia pessoal',
  finalText: 'Bom dia, pessoal.'
}

beforeEach(() => {
  db = openDatabase(':memory:')
  store = new ImportedDictationStore(db, () => new Date('2026-11-11T12:00:00.000Z'))
})

describe('storing imported dictations', () => {
  it('inserts a row with the word count of the final text', () => {
    store.insert(INPUT)
    const row = db.prepare('SELECT word_count, imported_at FROM imported_dictations').get() as { word_count: number; imported_at: string }
    expect(row).toEqual({ word_count: 3, imported_at: '2026-11-11T12:00:00.000Z' })
  })

  it('ignores a second insert with the same source and external id', () => {
    store.insert(INPUT)
    store.insert({ ...INPUT, rawText: 'changed' })
    expect(store.count()).toBe(1)
  })

  it('lists the external ids of one source', () => {
    store.insert(INPUT)
    store.insert({ ...INPUT, externalId: 'def' })
    expect([...store.externalIds('wispr')].sort()).toEqual(['abc', 'def'])
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/main/storage/imported-dictation-store.test.ts`
Expected: FAIL, cannot resolve `./imported-dictation-store`.

- [ ] **Step 3: Add the table**

In `src/main/storage/database.ts`, inside the `db.exec` template, after the `transforms` table:

```sql
    CREATE TABLE IF NOT EXISTS imported_dictations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      duration_ms INTEGER NOT NULL,
      word_count INTEGER NOT NULL,
      raw_text TEXT NOT NULL,
      final_text TEXT NOT NULL,
      imported_at TEXT NOT NULL,
      UNIQUE (source, external_id)
    );
    CREATE INDEX IF NOT EXISTS imported_dictations_created_at ON imported_dictations (created_at);
```

- [ ] **Step 4: Create the store**

`src/main/storage/imported-dictation-store.ts`:

```ts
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
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- src/main/storage`
Expected: PASS.

- [ ] **Step 6: Lint and commit**

```bash
git add src/main/storage/database.ts src/main/storage/imported-dictation-store.ts src/main/storage/imported-dictation-store.test.ts
git commit -m "feat: add the imported dictations table" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Read and plan Wispr Flow history

**Files:**
- Create: `src/main/personalization/wispr-history.ts`, `src/main/personalization/wispr-history.test.ts`
- Modify: `src/shared/types.ts`

- [ ] **Step 1: Add the preview type**

In `src/shared/types.ts`, before `WisprImportPreview`:

```ts
export interface WisprHistoryPreview {
  newCount: number
  importedCount: number
  skippedCount: number
  firstAt: string | null
  lastAt: string | null
}
```

- [ ] **Step 2: Write the failing test**

`src/main/personalization/wispr-history.test.ts`:

```ts
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { historyPreview, parseWisprTimestamp, planWisprHistory, readWisprHistory, type WisprHistoryRow } from './wispr-history'

function row(overrides: Partial<WisprHistoryRow>): WisprHistoryRow {
  return { id: 'a', timestamp: '2026-11-10 18:25:51.509 +00:00', duration: 4.2, asrText: 'tipo bom dia', formattedText: 'Bom dia.', ...overrides }
}

describe('Wispr timestamps', () => {
  it('converts a UTC timestamp to ISO', () => {
    expect(parseWisprTimestamp('2026-11-10 18:25:51.509 +00:00')).toBe('2026-11-10T18:25:51.509Z')
  })

  it('applies the offset', () => {
    expect(parseWisprTimestamp('2026-11-10 15:25:51 -03:00')).toBe('2026-11-10T18:25:51.000Z')
  })

  it.each(['yesterday', '2026-13-40 99:00:00 +00:00', 42, null])('rejects %j', (value) => {
    expect(parseWisprTimestamp(value)).toBeNull()
  })
})

describe('planning the history import', () => {
  it('maps a row to an imported dictation', () => {
    expect(planWisprHistory([row({})], new Set()).entries).toEqual([
      { source: 'wispr', externalId: 'a', createdAt: '2026-11-10T18:25:51.509Z', durationMs: 4200, rawText: 'tipo bom dia', finalText: 'Bom dia.' }
    ])
  })

  it('uses one text when the other is empty', () => {
    const [entry] = planWisprHistory([row({ asrText: null, formattedText: ' Olá. ' })], new Set()).entries
    expect([entry?.rawText, entry?.finalText]).toEqual(['Olá.', 'Olá.'])
  })

  it('uses zero for a missing duration', () => {
    expect(planWisprHistory([row({ duration: null })], new Set()).entries[0]?.durationMs).toBe(0)
  })

  it('skips rows without text or with a bad timestamp', () => {
    const plan = planWisprHistory([row({ id: 'x', asrText: '', formattedText: null }), row({ id: 'y', timestamp: 'bad' })], new Set())
    expect([plan.entries.length, plan.skippedCount]).toEqual([0, 2])
  })

  it('counts rows already imported', () => {
    const plan = planWisprHistory([row({ id: 'a' }), row({ id: 'b' })], new Set(['a']))
    expect([plan.entries.map((entry) => entry.externalId), plan.importedCount]).toEqual([['b'], 1])
  })

  it('summarizes the plan for the preview', () => {
    const plan = planWisprHistory(
      [row({ id: 'b', timestamp: '2026-11-10 10:00:00 +00:00' }), row({ id: 'a', timestamp: '2026-05-01 10:00:00 +00:00' })],
      new Set()
    )
    expect(historyPreview(plan)).toEqual({
      newCount: 2,
      importedCount: 0,
      skippedCount: 0,
      firstAt: '2026-05-01T10:00:00.000Z',
      lastAt: '2026-11-10T10:00:00.000Z'
    })
  })
})

describe('reading Wispr history', () => {
  it('reads only formatted and raw transcript rows', () => {
    const db = new DatabaseSync(':memory:')
    db.exec('CREATE TABLE History (transcriptEntityId VARCHAR(36) PRIMARY KEY, timestamp DATETIME, duration FLOAT, status VARCHAR(255), asrText TEXT, formattedText TEXT)')
    const insert = db.prepare('INSERT INTO History VALUES (?, ?, 1, ?, ?, ?)')
    insert.run('1', '2026-11-10 10:00:00 +00:00', 'formatted', 'a', 'A.')
    insert.run('2', '2026-11-10 11:00:00 +00:00', 'raw_transcript', 'b', null)
    insert.run('3', '2026-11-10 12:00:00 +00:00', 'dismissed', 'c', 'C.')
    expect(readWisprHistory(db)?.map((item) => item.id)).toEqual(['1', '2'])
  })

  it('returns null when the History table is missing', () => {
    expect(readWisprHistory(new DatabaseSync(':memory:'))).toBeNull()
  })
})
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npm test -- src/main/personalization/wispr-history.test.ts`
Expected: FAIL, cannot resolve `./wispr-history`.

- [ ] **Step 4: Implement**

`src/main/personalization/wispr-history.ts`:

```ts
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
```

- [ ] **Step 5: Run the tests**

Run: `npm test -- src/main/personalization/wispr-history.test.ts`
Expected: PASS.

- [ ] **Step 6: Lint and commit**

```bash
git add src/shared/types.ts src/main/personalization/wispr-history.ts src/main/personalization/wispr-history.test.ts
git commit -m "feat: read and plan the wispr flow dictation history" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: The Dictation history group in the Wispr importer

**Files:**
- Modify: `src/shared/types.ts`, `src/main/personalization/wispr-import.ts`, `src/main/personalization/wispr-import.test.ts`, `src/main/personalization/fake-wispr-data.ts`, `src/main/index.ts` (constructor only), `src/renderer/src/lib/format-import-result.ts`, `src/renderer/src/lib/format-import-result.test.ts`

- [ ] **Step 1: Extend the types**

In `src/shared/types.ts`:
- the `ready` branch of `WisprImportPreview` gains `history: WisprHistoryPreview | null` (after `style`);
- `WisprImportSelection` gains `history: boolean`;
- `WisprImportResult` gains `history: number`.

- [ ] **Step 2: Let the fake Wispr data write History rows**

In `src/main/personalization/fake-wispr-data.ts`, add:

```ts
export interface FakeWisprHistoryRow {
  id: string
  timestamp: string
  status: string
  asrText: string | null
  formattedText: string | null
  duration: number | null
}
```

Extend the `options` parameter type to `{ wal?: boolean; polishPromptsJson?: string; history?: FakeWisprHistoryRow[] }` and, after the `UserContext` block, add:

```ts
  if (options.history !== undefined) {
    db.exec(
      'CREATE TABLE `History` (`transcriptEntityId` VARCHAR(36) NOT NULL UNIQUE PRIMARY KEY, `asrText` TEXT, `formattedText` TEXT, `timestamp` DATETIME, `status` VARCHAR(255), `duration` FLOAT)'
    )
    const insertHistory = db.prepare('INSERT INTO History (transcriptEntityId, asrText, formattedText, timestamp, status, duration) VALUES (?, ?, ?, ?, ?, ?)')
    for (const item of options.history) insertHistory.run(item.id, item.asrText, item.formattedText, item.timestamp, item.status, item.duration)
  }
```

Update the JSDoc line to mention History.

- [ ] **Step 3: Write the failing importer tests**

In `src/main/personalization/wispr-import.test.ts`:
- import `ImportedDictationStore` from `'../storage/imported-dictation-store'` and `type FakeWisprHistoryRow` from `'./fake-wispr-data'`;
- add `let imported: ImportedDictationStore`, create it in `beforeEach` with `new ImportedDictationStore(db, now)`, and pass `imported` in the `importer()` helper;
- every existing `apply(...)` call that passes a selection object gets `history: false`, and every `toEqual` on an apply result gets `history: 0`.

Then append:

```ts
const HISTORY: FakeWisprHistoryRow[] = [
  { id: 'h1', timestamp: '2026-05-01 10:00:00.000 +00:00', status: 'formatted', asrText: 'tipo bom dia', formattedText: 'Bom dia.', duration: 2 },
  { id: 'h2', timestamp: '2026-11-10 18:25:51.509 +00:00', status: 'raw_transcript', asrText: 'vamos revisar', formattedText: null, duration: 3 },
  { id: 'h3', timestamp: '2026-11-10 19:00:00.000 +00:00', status: 'dismissed', asrText: 'ignored', formattedText: null, duration: 1 },
  { id: 'h4', timestamp: 'not a date', status: 'formatted', asrText: 'broken', formattedText: 'Broken.', duration: 1 }
]

function withHistory(rows: FakeWisprHistoryRow[] = HISTORY): void {
  dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
  createFakeWisprData(dataDir, ROWS, 'veryCasual', { history: rows })
}

const NO_GROUPS = { wordKeys: [], snippetKeys: [], transformKeys: [], style: false }

describe('previewing Wispr history', () => {
  it('does not offer history when the table is missing', () => {
    expect(ready(importer().preview()).history).toBeNull()
  })

  it('counts new and skipped dictations with their date range', () => {
    withHistory()
    expect(ready(importer().preview()).history).toEqual({
      newCount: 2,
      importedCount: 0,
      skippedCount: 1,
      firstAt: '2026-05-01T10:00:00.000Z',
      lastAt: '2026-11-10T18:25:51.509Z'
    })
  })
})

describe('importing Wispr history', () => {
  it('imports the new dictations', () => {
    withHistory()
    expect(importer().apply({ ...NO_GROUPS, history: true }).history).toBe(2)
  })

  it('stores the raw and final text', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: true })
    const rows = db.prepare('SELECT external_id, raw_text, final_text FROM imported_dictations ORDER BY external_id').all()
    expect(rows).toEqual([
      { external_id: 'h1', raw_text: 'tipo bom dia', final_text: 'Bom dia.' },
      { external_id: 'h2', raw_text: 'vamos revisar', final_text: 'vamos revisar' }
    ])
  })

  it('adds nothing on a second import', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: true })
    expect([importer().apply({ ...NO_GROUPS, history: true }).history, ready(importer().preview()).history?.importedCount]).toEqual([0, 2])
  })

  it('skips history when it is not selected', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: false })
    expect(imported.count()).toBe(0)
  })

  it('leaves the Wispr folder unchanged', () => {
    withHistory()
    const before = readdirSync(dataDir).sort()
    importer().apply({ ...NO_GROUPS, history: true })
    expect(readdirSync(dataDir).sort()).toEqual(before)
  })
})
```

- [ ] **Step 4: Run them to verify they fail**

Run: `npm test -- src/main/personalization/wispr-import.test.ts`
Expected: FAIL (`history` missing from the preview and result).

- [ ] **Step 5: Implement in `wispr-import.ts`**

- Import `historyPreview, planWisprHistory, readWisprHistory, type WisprHistoryRow` from `'./wispr-history'` and `type { ImportedDictationInput, ImportedDictationStore }` from `'../storage/imported-dictation-store'`.
- `WisprImporterDeps` gains `imported: ImportedDictationStore`.
- `Selection` gains `history: boolean`; `sanitizeSelection` sets `history: fields['history'] === true`.
- `WisprData` gains `history: WisprHistoryRow[] | null`; `readWisprData` sets `history: readWisprHistory(db)` (inside the same `try`, before `finally`).
- In `preview()`, add to the ready object:

```ts
      history: data.history === null ? null : historyPreview(planWisprHistory(data.history, this.deps.imported.externalIds('wispr'))),
```

- In `apply()`, after the `style` line and before `BEGIN`:

```ts
    const history: ImportedDictationInput[] =
      chosen.history && preview.history !== null && preview.history.newCount > 0 ? this.newHistoryEntries() : []
```

  inside the transaction, after the transforms loop: `for (const entry of history) this.deps.imported.insert(entry)`; return `history: history.length` in the result.
- Add the private method:

```ts
  private newHistoryEntries(): ImportedDictationInput[] {
    const rows = readWisprData(join(this.deps.getDataDir(), 'flow.sqlite')).history ?? []
    return planWisprHistory(rows, this.deps.imported.externalIds('wispr')).entries
  }
```

- [ ] **Step 6: Pass the store in `src/main/index.ts`**

Import `ImportedDictationStore` from `'./storage/imported-dictation-store'`, create `const imported = new ImportedDictationStore(db, () => new Date())` next to the other stores, and pass `imported` to `new WisprImporter({ ... })`.

- [ ] **Step 7: Mention history in the import result message**

In `src/renderer/src/lib/format-import-result.ts`, after the transforms line:

```ts
  if (result.history > 0) parts.push(count(result.history, 'dictation'))
```

and add, at the end of the file:

```ts
const MONTH = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric' })

export function formatHistoryDetail(history: WisprHistoryPreview): string {
  const parts: string[] = []
  if (history.firstAt !== null && history.lastAt !== null) {
    const first = MONTH.format(new Date(history.firstAt))
    const last = MONTH.format(new Date(history.lastAt))
    parts.push(first === last ? first : `${first} – ${last}`)
  }
  parts.push(`${history.importedCount} already imported`, `${history.skippedCount} skipped`)
  return parts.join(' · ')
}

export function formatHistoryLabel(history: WisprHistoryPreview): string {
  return count(history.newCount, 'dictation')
}
```

(import `type WisprHistoryPreview` from `@shared/types`). In `format-import-result.test.ts`, add `history: 0` to every existing result object and append:

```ts
  it('mentions imported dictations', () => {
    expect(formatImportResult({ words: 0, snippets: 0, transforms: 0, style: false, history: 2 })).toBe('Imported 0 words, 0 snippets and 2 dictations.')
  })
})

describe('history preview text', () => {
  const preview = { newCount: 1200, importedCount: 0, skippedCount: 3, firstAt: '2026-05-15T12:00:00.000Z', lastAt: '2026-11-10T12:00:00.000Z' }

  it('shows the date range and counts', () => {
    expect(formatHistoryDetail(preview)).toBe('May 2026 – Nov 2026 · 0 already imported · 3 skipped')
  })

  it('shows one month once', () => {
    expect(formatHistoryDetail({ ...preview, firstAt: '2026-11-02T12:00:00.000Z' })).toBe('Nov 2026 · 0 already imported · 3 skipped')
  })

  it('labels the number of dictations', () => {
    expect(formatHistoryLabel({ ...preview, newCount: 1 })).toBe('1 dictation')
  })
```

(close the describe blocks correctly; update the import line to include the two new functions).

- [ ] **Step 8: Run the tests and lint**

Run: `npm test -- src/main/personalization src/renderer/src/lib/format-import-result.test.ts` then `npm run lint`.
Expected: PASS and no type errors. If lint reports the dialog's `apply({...})` call missing `history`, add `history: false` there for now (Task 10 replaces it).

- [ ] **Step 9: Commit**

```bash
git add src/shared/types.ts src/main/personalization/wispr-import.ts src/main/personalization/wispr-import.test.ts src/main/personalization/fake-wispr-data.ts src/main/index.ts src/renderer/src/lib/format-import-result.ts src/renderer/src/lib/format-import-result.test.ts src/renderer/src/components/import/wispr-import-dialog.tsx
git commit -m "feat: import the wispr flow dictation history" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

(Leave `wispr-import-dialog.tsx` out of `git add` if it was not changed.)

---

### Task 5: Tokenizer and stopwords

**Files:**
- Create: `src/main/insights/tokenize.ts`, `src/main/insights/tokenize.test.ts`, `src/main/insights/stopwords.ts`

- [ ] **Step 1: Write the failing test**

`src/main/insights/tokenize.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { tokenizeSentences, tokenizeWords } from './tokenize'

describe('splitting words', () => {
  it('keeps accents, inner apostrophes and hyphens', () => {
    expect(tokenizeWords("Olá, guarda-chuva d'água!").map((token) => token.text)).toEqual(['olá', 'guarda-chuva', "d'água"])
  })

  it('builds keys that ignore case and accents', () => {
    expect(tokenizeWords('Então É').map((token) => token.key)).toEqual(['entao', 'e'])
  })

  it('returns nothing for punctuation only', () => {
    expect(tokenizeWords(' ... !? ')).toEqual([])
  })
})

describe('splitting sentences', () => {
  it('splits at punctuation and line breaks', () => {
    const sentences = tokenizeSentences('Oi. Tudo bem?\nSim… claro!')
    expect(sentences.map((tokens) => tokens.map((token) => token.text).join(' '))).toEqual(['oi', 'tudo bem', 'sim', 'claro'])
  })

  it('drops empty sentences', () => {
    expect(tokenizeSentences('... !!')).toEqual([])
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/main/insights/tokenize.test.ts`
Expected: FAIL, cannot resolve `./tokenize`.

- [ ] **Step 3: Implement**

`src/main/insights/tokenize.ts`:

```ts
import { foldText } from '@shared/normalize'

export interface Token {
  text: string
  key: string
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu
const SENTENCE_BREAK = /[.!?…]+|\n+/u

export function tokenizeWords(text: string): Token[] {
  return Array.from(text.matchAll(WORD), (match) => {
    const word = match[0].toLowerCase()
    return { text: word, key: foldText(word) }
  })
}

export function tokenizeSentences(text: string): Token[][] {
  return text
    .split(SENTENCE_BREAK)
    .map(tokenizeWords)
    .filter((tokens) => tokens.length > 0)
}
```

`src/main/insights/stopwords.ts` (keys are already folded: lower case, no accents):

```ts
const PORTUGUESE = [
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das', 'em', 'no', 'na', 'nos', 'nas',
  'num', 'numa', 'por', 'pelo', 'pela', 'pelos', 'pelas', 'pra', 'pro', 'para', 'com', 'sem', 'sob', 'sobre', 'entre',
  'ate', 'ao', 'aos', 'que', 'e', 'ou', 'mas', 'se', 'nao', 'sim', 'ja', 'mais', 'menos', 'muito', 'muita', 'muitos',
  'muitas', 'pouco', 'bem', 'mal', 'como', 'quando', 'onde', 'porque', 'pois', 'qual', 'quais', 'quem', 'eu', 'tu',
  'voce', 'voces', 'ele', 'ela', 'eles', 'elas', 'nos', 'me', 'te', 'se', 'lhe', 'lhes', 'meu', 'minha', 'meus',
  'minhas', 'seu', 'sua', 'seus', 'suas', 'nosso', 'nossa', 'isso', 'isto', 'esse', 'essa', 'esses', 'essas', 'este',
  'esta', 'estes', 'estas', 'aquele', 'aquela', 'aquilo', 'aqui', 'ai', 'la', 'ali', 'ser', 'sou', 'era', 'foi',
  'sao', 'estar', 'estou', 'estava', 'ter', 'tem', 'tenho', 'tinha', 'ha', 'vai', 'vou', 'vamos', 'fazer', 'faz',
  'so', 'tambem', 'ainda', 'agora', 'entao', 'tipo', 'ne', 'assim', 'gente', 'coisa', 'tudo', 'nada', 'algo', 'cada',
  'outro', 'outra', 'mesmo', 'mesma', 'pode', 'posso', 'vez', 'ok'
]

const ENGLISH = [
  'the', 'a', 'an', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were', 'be', 'it',
  'this', 'that', 'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'have', 'has', 'do', 'does', 'not', 'so', 'if',
  'at', 'as', 'by', 'from', 'just', 'like', 'can'
]

export const STOPWORDS: ReadonlySet<string> = new Set([...PORTUGUESE, ...ENGLISH])
```

- [ ] **Step 4: Run the tests, lint, commit**

Run: `npm test -- src/main/insights/tokenize.test.ts` (PASS) and `npm run lint`.

```bash
git add src/main/insights/tokenize.ts src/main/insights/tokenize.test.ts src/main/insights/stopwords.ts
git commit -m "feat: add the insights tokenizer and stopwords" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Usage stats

**Files:**
- Create: `src/main/insights/usage-stats.ts`, `src/main/insights/usage-stats.test.ts`

- [ ] **Step 1: Write the failing test**

`src/main/insights/usage-stats.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { computeHeatmap, computePeak, computeStreaks, computeTotals, localDayKey, type UsageRow } from './usage-stats'

const NOW = new Date(2026, 10, 11, 12)

function row(date: Date, wordCount = 10, durationMs = 6_000): UsageRow {
  return { createdAt: date.toISOString(), durationMs, wordCount }
}

function daysAgo(days: number, hour = 10): Date {
  return new Date(2026, 10, 11 - days, hour)
}

describe('totals', () => {
  it('sums words, dictations and minutes', () => {
    const totals = computeTotals([row(NOW, 100, 60_000), row(NOW, 100, 60_000)], 40)
    expect([totals.words, totals.dictations, totals.minutes]).toEqual([200, 2, 2])
  })

  it('computes words per minute and time saved', () => {
    const totals = computeTotals([row(NOW, 100, 60_000), row(NOW, 100, 60_000)], 40)
    expect([totals.wpm, totals.savedMinutes]).toEqual([100, 3])
  })

  it('never reports negative time saved', () => {
    expect(computeTotals([row(NOW, 10, 600_000)], 40).savedMinutes).toBe(0)
  })

  it('has no words per minute without recorded time', () => {
    expect(computeTotals([], 40).wpm).toBeNull()
  })
})

describe('peak time', () => {
  it('finds the weekday and hour with the most words', () => {
    const { peak, wordsByHour } = computePeak([row(new Date(2026, 10, 13, 16), 100), row(new Date(2026, 10, 9, 9), 50)])
    expect([peak, wordsByHour[16]]).toEqual([{ weekday: 4, hour: 16 }, 100])
  })

  it('prefers the earliest weekday on a tie', () => {
    expect(computePeak([row(new Date(2026, 10, 13, 16), 50), row(new Date(2026, 10, 9, 9), 50)]).peak).toEqual({ weekday: 0, hour: 9 })
  })

  it('has no peak without words', () => {
    expect(computePeak([]).peak).toBeNull()
  })
})

describe('heatmap', () => {
  it('covers 53 weeks from Monday to the Sunday of this week', () => {
    const days = computeHeatmap([], NOW)
    expect([days.length, days[0]?.date, days.at(-1)?.date]).toEqual([371, '2025-11-10', '2026-11-15'])
  })

  it('marks days after today as future', () => {
    const days = computeHeatmap([], NOW)
    expect([days.find((day) => day.date === '2026-11-11')?.future, days.find((day) => day.date === '2026-11-12')?.future]).toEqual([false, true])
  })

  it('assigns levels by quartile of active days', () => {
    const days = computeHeatmap([row(daysAgo(1), 10), row(daysAgo(2), 20), row(daysAgo(3), 30), row(daysAgo(4), 40)], NOW)
    const levels = [4, 3, 2, 1].map((ago) => days.find((day) => day.date === localDayKey(daysAgo(ago)))?.level)
    expect(levels).toEqual([4, 3, 2, 1])
  })

  it('uses level 0 for days without words', () => {
    expect(computeHeatmap([], NOW).every((day) => day.level === 0)).toBe(true)
  })
})

describe('streaks', () => {
  it('counts days in a row up to today', () => {
    const rows = [row(daysAgo(0)), row(daysAgo(1)), row(daysAgo(2)), row(daysAgo(4))]
    expect(computeStreaks(rows, NOW).days).toBe(3)
  })

  it('counts from yesterday when there is nothing today yet', () => {
    expect(computeStreaks([row(daysAgo(1)), row(daysAgo(2))], NOW).days).toBe(2)
  })

  it('is zero after a missed day', () => {
    expect(computeStreaks([row(daysAgo(2))], NOW).days).toBe(0)
  })

  it('counts weeks in a row across a week boundary', () => {
    const rows = [row(new Date(2026, 10, 9)), row(new Date(2026, 10, 8)), row(new Date(2026, 9, 28))]
    expect(computeStreaks(rows, NOW).weeks).toBe(3)
  })

  it('counts weeks from last week when this week has nothing yet', () => {
    expect(computeStreaks([row(new Date(2026, 10, 8)), row(new Date(2026, 10, 1))], NOW).weeks).toBe(2)
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/main/insights/usage-stats.test.ts`
Expected: FAIL, cannot resolve `./usage-stats`.

- [ ] **Step 3: Implement**

`src/main/insights/usage-stats.ts`:

```ts
import type { HeatmapDay, HeatmapLevel, InsightsStreaks, InsightsTotals, PeakTime } from '@shared/types'

export interface UsageRow {
  createdAt: string
  durationMs: number
  wordCount: number
}

export const HEATMAP_WEEKS = 53

export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function startOfDay(date: Date): Date {
  return addDays(date, 0)
}

function startOfWeek(date: Date): Date {
  return addDays(date, -weekdayIndex(date))
}

export function computeTotals(rows: UsageRow[], typingWpm: number): InsightsTotals {
  const words = rows.reduce((sum, row) => sum + row.wordCount, 0)
  const minutes = rows.reduce((sum, row) => sum + row.durationMs, 0) / 60_000
  return {
    words,
    dictations: rows.length,
    minutes,
    wpm: minutes > 0 ? Math.round(words / minutes) : null,
    savedMinutes: Math.max(0, words / typingWpm - minutes)
  }
}

export function computePeak(rows: UsageRow[]): { peak: PeakTime | null; wordsByHour: number[] } {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  const wordsByHour = new Array<number>(24).fill(0)
  for (const row of rows) {
    const date = new Date(row.createdAt)
    const hours = grid[weekdayIndex(date)]
    if (hours) hours[date.getHours()] = (hours[date.getHours()] ?? 0) + row.wordCount
    wordsByHour[date.getHours()] = (wordsByHour[date.getHours()] ?? 0) + row.wordCount
  }
  let peak: PeakTime | null = null
  let best = 0
  for (let weekday = 0; weekday < 7; weekday++) {
    for (let hour = 0; hour < 24; hour++) {
      const words = grid[weekday]?.[hour] ?? 0
      if (words > best) {
        best = words
        peak = { weekday, hour }
      }
    }
  }
  return { peak, wordsByHour }
}

function levelOf(words: number, thresholds: number[]): HeatmapLevel {
  return (1 + thresholds.filter((threshold) => words > threshold).length) as HeatmapLevel
}

export function computeHeatmap(rows: UsageRow[], now: Date): HeatmapDay[] {
  const wordsByDay = new Map<string, number>()
  for (const row of rows) {
    const key = localDayKey(new Date(row.createdAt))
    wordsByDay.set(key, (wordsByDay.get(key) ?? 0) + row.wordCount)
  }
  const first = addDays(startOfWeek(now), -7 * (HEATMAP_WEEKS - 1))
  const today = localDayKey(now)
  const days = Array.from({ length: HEATMAP_WEEKS * 7 }, (_, index) => {
    const date = localDayKey(addDays(first, index))
    return { date, words: wordsByDay.get(date) ?? 0, future: date > today }
  })
  const active = days
    .filter((day) => !day.future && day.words > 0)
    .map((day) => day.words)
    .sort((a, b) => a - b)
  const thresholds = [1, 2, 3].map((quarter) => active[Math.floor(((active.length - 1) * quarter) / 4)] ?? 0)
  return days.map((day) => ({ ...day, level: day.future || day.words === 0 ? 0 : levelOf(day.words, thresholds) }))
}

function countBack(keys: Set<string>, current: Date, step: number): number {
  let cursor = keys.has(localDayKey(current)) ? current : addDays(current, -step)
  let count = 0
  while (keys.has(localDayKey(cursor))) {
    count += 1
    cursor = addDays(cursor, -step)
  }
  return count
}

export function computeStreaks(rows: UsageRow[], now: Date): InsightsStreaks {
  const days = new Set(rows.map((row) => localDayKey(new Date(row.createdAt))))
  const weeks = new Set(rows.map((row) => localDayKey(startOfWeek(new Date(row.createdAt)))))
  return { days: countBack(days, startOfDay(now), 1), weeks: countBack(weeks, startOfWeek(now), 7) }
}
```

- [ ] **Step 4: Run the tests, lint, commit**

Run: `npm test -- src/main/insights/usage-stats.test.ts` (PASS) and `npm run lint`.

```bash
git add src/main/insights/usage-stats.ts src/main/insights/usage-stats.test.ts
git commit -m "feat: compute usage totals, peak time, heatmap and streaks" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Speech patterns

**Files:**
- Create: `src/main/insights/speech-patterns.ts`, `src/main/insights/speech-patterns.test.ts`

- [ ] **Step 1: Write the failing test**

`src/main/insights/speech-patterns.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { computeCleanup, computeFillers, computePhrases, computeSentences, computeTopWords, type TextRow } from './speech-patterns'

function rows(...texts: string[]): TextRow[] {
  return texts.map((rawText) => ({ rawText, finalText: rawText }))
}

function repeat(text: string, times: number): string[] {
  return Array.from({ length: times }, () => text)
}

describe('filler words', () => {
  it('counts single and multi-word fillers per 100 words', () => {
    const stats = computeFillers(rows('Tipo, eu acho. Na verdade tipo isso'), null, ['tipo', 'na verdade'])
    expect(stats.map((stat) => [stat.word, stat.count, stat.per100])).toEqual([
      ['tipo', 2, 28.57],
      ['na verdade', 1, 14.29]
    ])
  })

  it('matches ignoring case and accents', () => {
    expect(computeFillers(rows('NE né Né'), null, ['né'])[0]?.count).toBe(3)
  })

  it('compares with the previous period', () => {
    const [stat] = computeFillers(rows('tipo a b c'), rows('tipo a b c d e f g'), ['tipo'])
    expect([stat?.previousPer100, stat?.changePercent]).toEqual([12.5, 100])
  })

  it('has no change when the previous rate is zero', () => {
    const [stat] = computeFillers(rows('tipo a'), rows('a b'), ['tipo'])
    expect([stat?.previousPer100, stat?.changePercent]).toEqual([0, null])
  })

  it('has no previous rate without a previous period', () => {
    expect(computeFillers(rows('tipo'), null, ['tipo'])[0]?.previousPer100).toBeNull()
  })

  it('sorts by count, then list order', () => {
    expect(computeFillers(rows('tipo tipo né'), null, ['aí', 'tipo', 'né']).map((stat) => stat.word)).toEqual(['tipo', 'né', 'aí'])
  })
})

describe('repeated phrases', () => {
  it('finds a phrase said three times and absorbs its parts', () => {
    expect(computePhrases(rows(...repeat('Quero ver o relatório final.', 3)))).toEqual([{ phrase: 'quero ver o relatório final', count: 3 }])
  })

  it('ignores phrases said fewer than three times', () => {
    expect(computePhrases(rows(...repeat('Quero ver o relatório final.', 2)))).toEqual([])
  })

  it('does not cross sentence boundaries', () => {
    expect(computePhrases(rows(...repeat('Vamos ver. Projeto novo agora', 3))).map((stat) => stat.phrase)).toEqual(['projeto novo agora'])
  })

  it('requires two words that are not stopwords', () => {
    expect(computePhrases(rows(...repeat('de que a gente', 3)))).toEqual([])
  })

  it('keeps a shorter phrase said more often on its own', () => {
    const result = computePhrases(rows(...repeat('Quero ver o relatório final.', 3), ...repeat('Quero ver o relatório.', 2)))
    expect(result).toEqual([
      { phrase: 'quero ver o relatório', count: 5 },
      { phrase: 'quero ver o relatório final', count: 3 }
    ])
  })

  it('shows the most frequent form', () => {
    const result = computePhrases(rows(...repeat('Relatório final pronto.', 2), 'relatorio final pronto.'))
    expect(result[0]?.phrase).toBe('relatório final pronto')
  })
})

describe('most used words', () => {
  it('ranks words without stopwords and single-word fillers', () => {
    expect(computeTopWords(rows('o projeto tipo projeto design design design'), ['tipo'])).toEqual([
      { word: 'design', count: 3 },
      { word: 'projeto', count: 2 }
    ])
  })

  it('skips numbers and single letters', () => {
    expect(computeTopWords(rows('x 2026 2026 casa'), [])).toEqual([{ word: 'casa', count: 1 }])
  })
})

describe('cleanup', () => {
  it('reports the share of words removed and which ones', () => {
    expect(computeCleanup([{ rawText: 'tipo eu acho que sim', finalText: 'Eu acho que sim.' }])).toEqual({
      removedPercent: 20,
      removedWords: [{ word: 'tipo', count: 1 }]
    })
  })

  it('counts only the extra copies of a word', () => {
    expect(computeCleanup([{ rawText: 'que que que bom', finalText: 'que bom' }]).removedWords).toEqual([{ word: 'que', count: 2 }])
  })

  it('has no percent without words', () => {
    expect(computeCleanup([]).removedPercent).toBeNull()
  })
})

describe('sentences', () => {
  it('averages words per sentence', () => {
    expect(computeSentences(rows('Um dois três. Quatro cinco.'))).toEqual({ averageWords: 2.5, longPercent: 0 })
  })

  it('reports the share of sentences over 30 words', () => {
    const long = `${Array.from({ length: 31 }, () => 'palavra').join(' ')}.`
    expect(computeSentences(rows(long, 'Curta.'))?.longPercent).toBe(50)
  })

  it('skips rows without sentence punctuation', () => {
    expect(computeSentences(rows('sem pontuação nenhuma aqui'))).toBeNull()
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/main/insights/speech-patterns.test.ts`
Expected: FAIL, cannot resolve `./speech-patterns`.

- [ ] **Step 3: Implement**

`src/main/insights/speech-patterns.ts`:

```ts
import type { FillerWordStat, PhraseStat, SpeechPatterns, WordStat } from '@shared/types'
import { STOPWORDS } from './stopwords'
import { tokenizeSentences, tokenizeWords, type Token } from './tokenize'

export interface TextRow {
  rawText: string
  finalText: string
}

const PHRASE_MIN_WORDS = 3
const PHRASE_MAX_WORDS = 5
const PHRASE_MIN_COUNT = 3
const PHRASE_LIMIT = 10
const TOP_WORDS_LIMIT = 15
const REMOVED_WORDS_LIMIT = 10
const LONG_SENTENCE_WORDS = 30
const SENTENCE_PUNCTUATION = /[.!?]/
const DIGITS_ONLY = /^\p{N}+$/u

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

class FormCounter {
  private readonly counts = new Map<string, number>()
  private readonly forms = new Map<string, Map<string, number>>()

  add(key: string, form: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
    const forms = this.forms.get(key) ?? new Map<string, number>()
    forms.set(form, (forms.get(form) ?? 0) + 1)
    this.forms.set(key, forms)
  }

  formOf(key: string): string {
    let best = key
    let bestCount = 0
    for (const [form, count] of this.forms.get(key) ?? []) {
      if (count > bestCount) {
        best = form
        bestCount = count
      }
    }
    return best
  }

  top(limit: number): WordStat[] {
    return [...this.counts]
      .map(([key, count]) => ({ word: this.formOf(key), count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
      .slice(0, limit)
  }
}

function keyOf(tokens: Token[]): string {
  return tokens.map((token) => token.key).join(' ')
}

function countSequence(tokens: Token[], keys: string[]): number {
  let count = 0
  for (let start = 0; start + keys.length <= tokens.length; start++) {
    if (keys.every((key, offset) => tokens[start + offset]?.key === key)) count += 1
  }
  return count
}

function fillerCounts(rows: TextRow[], fillers: string[][]): { words: number; counts: number[] } {
  const counts = fillers.map(() => 0)
  let words = 0
  for (const row of rows) {
    const tokens = tokenizeWords(row.rawText)
    words += tokens.length
    fillers.forEach((keys, index) => {
      counts[index] = (counts[index] ?? 0) + countSequence(tokens, keys)
    })
  }
  return { words, counts }
}

function per100(count: number, words: number): number {
  return words === 0 ? 0 : (count * 100) / words
}

export function computeFillers(current: TextRow[], previous: TextRow[] | null, fillerWords: string[]): FillerWordStat[] {
  const fillers = fillerWords.map((word) => tokenizeWords(word).map((token) => token.key))
  const now = fillerCounts(current, fillers)
  const before = previous === null ? null : fillerCounts(previous, fillers)
  return fillerWords
    .map((word, index) => {
      const count = now.counts[index] ?? 0
      const rate = per100(count, now.words)
      const previousRate = before === null ? null : per100(before.counts[index] ?? 0, before.words)
      const stat: FillerWordStat = {
        word,
        count,
        per100: round(rate, 2),
        previousPer100: previousRate === null ? null : round(previousRate, 2),
        changePercent: previousRate ? Math.round(((rate - previousRate) / previousRate) * 100) : null
      }
      return { stat, index }
    })
    .sort((a, b) => b.stat.count - a.stat.count || a.index - b.index)
    .map(({ stat }) => stat)
}

export function computePhrases(rows: TextRow[]): PhraseStat[] {
  const sentences = rows.flatMap((row) => tokenizeSentences(row.rawText))
  const candidates: Array<{ key: string; size: number; count: number }> = []
  let shorter: Map<string, number> | null = null
  for (let size = PHRASE_MIN_WORDS; size <= PHRASE_MAX_WORDS; size++) {
    const counts = new Map<string, number>()
    for (const tokens of sentences) {
      for (let start = 0; start + size <= tokens.length; start++) {
        const window = tokens.slice(start, start + size)
        if (shorter !== null && (shorter.get(keyOf(window.slice(0, -1))) ?? 0) < PHRASE_MIN_COUNT) continue
        const key = keyOf(window)
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
    for (const [key, count] of counts) {
      const meaningful = key.split(' ').filter((word) => !STOPWORDS.has(word)).length
      if (count >= PHRASE_MIN_COUNT && meaningful >= 2) candidates.push({ key, size, count })
    }
    shorter = counts
  }
  const absorbed = new Set<string>()
  for (const candidate of candidates) {
    const words = candidate.key.split(' ')
    for (let size = PHRASE_MIN_WORDS; size < words.length; size++) {
      for (let start = 0; start + size <= words.length; start++) absorbed.add(`${words.slice(start, start + size).join(' ')}|${candidate.count}`)
    }
  }
  const top = candidates
    .filter((candidate) => !absorbed.has(`${candidate.key}|${candidate.count}`))
    .sort((a, b) => b.count - a.count || b.size - a.size || a.key.localeCompare(b.key))
    .slice(0, PHRASE_LIMIT)
  const wanted = new Set(top.map((candidate) => candidate.key))
  const forms = new FormCounter()
  for (const tokens of sentences) {
    for (let size = PHRASE_MIN_WORDS; size <= PHRASE_MAX_WORDS; size++) {
      for (let start = 0; start + size <= tokens.length; start++) {
        const window = tokens.slice(start, start + size)
        const key = keyOf(window)
        if (wanted.has(key)) forms.add(key, window.map((token) => token.text).join(' '))
      }
    }
  }
  return top.map((candidate) => ({ phrase: forms.formOf(candidate.key), count: candidate.count }))
}

export function computeTopWords(rows: TextRow[], fillerWords: string[]): WordStat[] {
  const fillerKeys = new Set(
    fillerWords
      .map((word) => tokenizeWords(word))
      .filter((tokens) => tokens.length === 1)
      .map((tokens) => tokens[0]?.key ?? '')
  )
  const counter = new FormCounter()
  for (const row of rows) {
    for (const token of tokenizeWords(row.rawText)) {
      if (token.key.length < 2 || DIGITS_ONLY.test(token.key) || STOPWORDS.has(token.key) || fillerKeys.has(token.key)) continue
      counter.add(token.key, token.text)
    }
  }
  return counter.top(TOP_WORDS_LIMIT)
}

export function computeCleanup(rows: TextRow[]): SpeechPatterns['cleanup'] {
  let rawWords = 0
  let removed = 0
  const counter = new FormCounter()
  for (const row of rows) {
    const raw = tokenizeWords(row.rawText)
    const final = tokenizeWords(row.finalText)
    rawWords += raw.length
    removed += Math.max(0, raw.length - final.length)
    const remaining = new Map<string, number>()
    for (const token of final) remaining.set(token.key, (remaining.get(token.key) ?? 0) + 1)
    for (const token of raw) {
      const left = remaining.get(token.key) ?? 0
      if (left > 0) remaining.set(token.key, left - 1)
      else counter.add(token.key, token.text)
    }
  }
  return {
    removedPercent: rawWords === 0 ? null : round((removed * 100) / rawWords, 1),
    removedWords: counter.top(REMOVED_WORDS_LIMIT)
  }
}

export function computeSentences(rows: TextRow[]): SpeechPatterns['sentences'] {
  const lengths = rows
    .filter((row) => SENTENCE_PUNCTUATION.test(row.rawText))
    .flatMap((row) => tokenizeSentences(row.rawText).map((tokens) => tokens.length))
  if (lengths.length === 0) return null
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const long = lengths.filter((length) => length > LONG_SENTENCE_WORDS).length
  return { averageWords: round(total / lengths.length, 1), longPercent: round((long * 100) / lengths.length, 1) }
}

export function computeSpeechPatterns(current: TextRow[], previous: TextRow[] | null, fillerWords: string[]): SpeechPatterns {
  return {
    rawWords: current.reduce((sum, row) => sum + tokenizeWords(row.rawText).length, 0),
    fillers: computeFillers(current, previous, fillerWords),
    phrases: computePhrases(current),
    topWords: computeTopWords(current, fillerWords),
    cleanup: computeCleanup(current),
    sentences: computeSentences(current)
  }
}
```

- [ ] **Step 4: Run the tests, lint, commit**

Run: `npm test -- src/main/insights/speech-patterns.test.ts` (PASS) and `npm run lint`.

```bash
git add src/main/insights/speech-patterns.ts src/main/insights/speech-patterns.test.ts
git commit -m "feat: compute filler words, repeated phrases and other speech patterns" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Reading rows and computing the whole result

**Files:**
- Create: `src/main/insights/insights-rows.ts`, `src/main/insights/insights-rows.test.ts`, `src/main/insights/compute-insights.ts`, `src/main/insights/compute-insights.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/main/insights/insights-rows.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase, type Db } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { countImported, readTextRows, readUsageRows } from './insights-rows'

let db: Db

function addDictation(createdAt: string, text: string, status: 'done' | 'failed' = 'done'): void {
  const history = new HistoryStore(db)
  const { id } = history.create({ createdAt, durationMs: 1000 })
  history.update(id, { status, rawText: `${text} raw`, finalText: text, wordCount: text.split(' ').length })
}

function addImported(createdAt: string, text: string): void {
  new ImportedDictationStore(db, () => new Date()).insert({ source: 'wispr', externalId: createdAt, createdAt, durationMs: 2000, rawText: text, finalText: text })
}

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('reading usage rows', () => {
  it('combines done dictations and imported ones in date order', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'um dois')
    addImported('2026-11-01T10:00:00.000Z', 'três')
    expect(readUsageRows(db)).toEqual([
      { createdAt: '2026-11-01T10:00:00.000Z', durationMs: 2000, wordCount: 1 },
      { createdAt: '2026-11-10T10:00:00.000Z', durationMs: 1000, wordCount: 2 }
    ])
  })

  it('skips dictations that are not done', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'um dois', 'failed')
    expect(readUsageRows(db)).toEqual([])
  })
})

describe('reading text rows', () => {
  it('returns raw and final text inside the window', () => {
    addDictation('2026-11-10T10:00:00.000Z', 'dentro')
    addDictation('2026-10-01T10:00:00.000Z', 'fora')
    expect(readTextRows(db, '2026-11-01T00:00:00.000Z', '2026-11-11T00:00:00.000Z')).toEqual([{ rawText: 'dentro raw', finalText: 'dentro' }])
  })

  it('reads everything before the end without a start', () => {
    addDictation('2026-10-01T10:00:00.000Z', 'antigo')
    expect(readTextRows(db, null, '2026-11-11T00:00:00.000Z')).toHaveLength(1)
  })

  it('excludes a row at the end of the window', () => {
    addDictation('2026-11-11T00:00:00.000Z', 'limite')
    expect(readTextRows(db, null, '2026-11-11T00:00:00.000Z')).toEqual([])
  })
})

describe('counting imported dictations', () => {
  it('counts the imported rows', () => {
    addImported('2026-11-01T10:00:00.000Z', 'um')
    expect(countImported(db)).toBe(1)
  })
})
```

`src/main/insights/compute-insights.test.ts`:

```ts
import { beforeEach, describe, expect, it } from 'vitest'
import type { InsightsRequest } from '@shared/types'
import { openDatabase, type Db } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { computeInsights, periodWindow } from './compute-insights'

const NOW = new Date(2026, 10, 11, 12)
let db: Db

function daysAgo(days: number): string {
  return new Date(NOW.getTime() - days * 86_400_000).toISOString()
}

function addDictation(createdAt: string, text: string): void {
  const history = new HistoryStore(db)
  const { id } = history.create({ createdAt, durationMs: 60_000 })
  history.update(id, { status: 'done', rawText: text, finalText: text, wordCount: text.split(' ').length })
}

function request(period: InsightsRequest['period']): InsightsRequest {
  return { period, now: NOW.toISOString(), fillerWords: ['tipo'], typingWpm: 40 }
}

beforeEach(() => {
  db = openDatabase(':memory:')
})

describe('period windows', () => {
  it('starts 30 days ago with a previous window of the same length', () => {
    expect(periodWindow('30d', NOW)).toEqual({ start: daysAgo(30), previousStart: daysAgo(60) })
  })

  it('has no start for all time', () => {
    expect(periodWindow('all', NOW)).toEqual({ start: null, previousStart: null })
  })
})

describe('computing insights', () => {
  it('counts only the rows inside the period', () => {
    addDictation(daysAgo(10), 'um dois')
    addDictation(daysAgo(40), 'três quatro cinco')
    expect([computeInsights(db, request('30d')).totals.words, computeInsights(db, request('all')).totals.words]).toEqual([2, 5])
  })

  it('compares filler words with the previous period', () => {
    addDictation(daysAgo(10), 'tipo a')
    addDictation(daysAgo(40), 'a b c tipo')
    expect(computeInsights(db, request('30d')).patterns.fillers[0]?.previousPer100).toBe(25)
  })

  it('uses every row for the streaks', () => {
    addDictation(daysAgo(0), 'hoje')
    addDictation(daysAgo(1), 'ontem')
    expect(computeInsights(db, request('7d')).streaks.days).toBe(2)
  })

  it('counts imported dictations', () => {
    new ImportedDictationStore(db, () => NOW).insert({ source: 'wispr', externalId: 'x', createdAt: daysAgo(3), durationMs: 1000, rawText: 'oi', finalText: 'Oi.' })
    const insights = computeInsights(db, request('30d'))
    expect([insights.importedCount, insights.totals.dictations]).toEqual([1, 1])
  })
})
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npm test -- src/main/insights/insights-rows.test.ts src/main/insights/compute-insights.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement `insights-rows.ts`**

```ts
import type { Db } from '../storage/database'
import type { TextRow } from './speech-patterns'
import type { UsageRow } from './usage-stats'

const ALL_ROWS = `
  SELECT created_at, duration_ms, word_count, raw_text, final_text FROM dictations WHERE status = 'done'
  UNION ALL
  SELECT created_at, duration_ms, word_count, raw_text, final_text FROM imported_dictations`

export function readUsageRows(db: Db): UsageRow[] {
  const rows = db.prepare(`SELECT created_at, duration_ms, word_count FROM (${ALL_ROWS}) ORDER BY created_at`).all() as unknown as Array<{
    created_at: string
    duration_ms: number
    word_count: number
  }>
  return rows.map((row) => ({ createdAt: row.created_at, durationMs: row.duration_ms, wordCount: row.word_count }))
}

export function readTextRows(db: Db, fromIso: string | null, toIso: string): TextRow[] {
  const rows = db
    .prepare(`SELECT raw_text, final_text FROM (${ALL_ROWS}) WHERE (? IS NULL OR created_at >= ?) AND created_at < ? ORDER BY created_at`)
    .all(fromIso, fromIso, toIso) as unknown as Array<{ raw_text: string | null; final_text: string | null }>
  return rows.map((row) => ({ rawText: row.raw_text ?? row.final_text ?? '', finalText: row.final_text ?? row.raw_text ?? '' }))
}

export function countImported(db: Db): number {
  const row = db.prepare('SELECT COUNT(*) AS total FROM imported_dictations').get() as { total: number }
  return row.total
}
```

- [ ] **Step 4: Implement `compute-insights.ts`**

```ts
import type { Insights, InsightsPeriod, InsightsRequest } from '@shared/types'
import type { Db } from '../storage/database'
import { countImported, readTextRows, readUsageRows } from './insights-rows'
import { computeSpeechPatterns } from './speech-patterns'
import { computeHeatmap, computePeak, computeStreaks, computeTotals } from './usage-stats'

const DAY_MS = 86_400_000

export const PERIOD_DAYS: Record<Exclude<InsightsPeriod, 'all'>, number> = { '7d': 7, '30d': 30, '12m': 365 }

export function periodWindow(period: InsightsPeriod, now: Date): { start: string | null; previousStart: string | null } {
  if (period === 'all') return { start: null, previousStart: null }
  const length = PERIOD_DAYS[period] * DAY_MS
  return {
    start: new Date(now.getTime() - length).toISOString(),
    previousStart: new Date(now.getTime() - 2 * length).toISOString()
  }
}

export function computeInsights(db: Db, request: InsightsRequest): Insights {
  const now = new Date(request.now)
  const endExclusive = new Date(now.getTime() + 1).toISOString()
  const { start, previousStart } = periodWindow(request.period, now)
  const pastRows = readUsageRows(db).filter((row) => row.createdAt < endExclusive)
  const periodRows = start === null ? pastRows : pastRows.filter((row) => row.createdAt >= start)
  const current = readTextRows(db, start, endExclusive)
  const previous = start === null || previousStart === null ? null : readTextRows(db, previousStart, start)
  const { peak, wordsByHour } = computePeak(periodRows)
  return {
    period: request.period,
    totals: computeTotals(periodRows, request.typingWpm),
    streaks: computeStreaks(pastRows, now),
    heatmap: computeHeatmap(pastRows, now),
    peak,
    wordsByHour,
    patterns: computeSpeechPatterns(current, previous, request.fillerWords),
    importedCount: countImported(db)
  }
}
```

- [ ] **Step 5: Run the tests, lint, commit**

Run: `npm test -- src/main/insights` (PASS) and `npm run lint`.

```bash
git add src/main/insights/insights-rows.ts src/main/insights/insights-rows.test.ts src/main/insights/compute-insights.ts src/main/insights/compute-insights.test.ts
git commit -m "feat: read insights rows and compute the whole result" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 9: The worker and the insights service

**Files:**
- Create: `src/main/insights/insights-service.ts`, `src/main/insights/insights-service.test.ts`, `src/main/insights/insights-worker.ts`

- [ ] **Step 1: Write the failing test**

`src/main/insights/insights-service.test.ts`:

```ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Insights, InsightsRequest } from '@shared/types'
import { INSIGHTS_FAILED_MESSAGE, InsightsService, type InsightsWorker, type WorkerRequest } from './insights-service'

const REQUEST: InsightsRequest = { period: '30d', now: '2026-11-11T12:00:00.000Z', fillerWords: [], typingWpm: 40 }
const INSIGHTS = { period: '30d' } as unknown as Insights

class FakeWorker implements InsightsWorker {
  readonly posted: WorkerRequest[] = []
  terminated = false
  private readonly listeners = new Map<string, Array<(value: unknown) => void>>()

  postMessage(message: WorkerRequest): void {
    this.posted.push(message)
  }

  on(event: 'message' | 'error' | 'exit', listener: (value: unknown) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
    return this
  }

  emit(event: 'message' | 'error' | 'exit', value: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(value)
  }

  terminate(): Promise<number> {
    this.terminated = true
    return Promise.resolve(0)
  }
}

let workers: FakeWorker[]
let service: InsightsService

beforeEach(() => {
  workers = []
  service = new InsightsService({
    createWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
    timeoutMs: 1000
  })
})

afterEach(() => {
  vi.useRealTimers()
})

function answerLast(response: Record<string, unknown>): void {
  const worker = workers.at(-1)
  const id = worker?.posted.at(-1)?.id
  worker?.emit('message', { id, ...response })
}

describe('asking the worker', () => {
  it('resolves with the worker answer', async () => {
    const pending = service.get(REQUEST)
    answerLast({ ok: true, insights: INSIGHTS })
    await expect(pending).resolves.toBe(INSIGHTS)
  })

  it('sends the request to the worker', () => {
    void service.get(REQUEST)
    expect(workers[0]?.posted[0]?.request).toEqual(REQUEST)
  })

  it('reuses one worker for several requests', () => {
    void service.get(REQUEST)
    void service.get(REQUEST)
    expect(workers).toHaveLength(1)
  })
})

describe('worker failures', () => {
  it('rejects with a plain message when the worker reports an error', async () => {
    const pending = service.get(REQUEST)
    answerLast({ ok: false, error: 'no such table: dictations' })
    await expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
  })

  it('rejects pending requests and starts a new worker after an exit', async () => {
    const pending = service.get(REQUEST)
    workers[0]?.emit('exit', 1)
    await expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    void service.get(REQUEST)
    expect(workers).toHaveLength(2)
  })

  it('times out and terminates the worker', async () => {
    vi.useFakeTimers()
    const pending = service.get(REQUEST)
    const assertion = expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
    expect(workers[0]?.terminated).toBe(true)
  })

  it('terminates the worker when disposed', () => {
    void service.get(REQUEST).catch(() => undefined)
    service.dispose()
    expect(workers[0]?.terminated).toBe(true)
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/main/insights/insights-service.test.ts`
Expected: FAIL, cannot resolve `./insights-service`.

- [ ] **Step 3: Implement the service**

`src/main/insights/insights-service.ts`:

```ts
import { messageOf } from '@shared/text'
import type { Insights, InsightsRequest } from '@shared/types'

export const INSIGHTS_FAILED_MESSAGE = 'Could not analyze your dictations'
export const INSIGHTS_TIMEOUT_MS = 20_000

export interface WorkerRequest {
  id: number
  request: InsightsRequest
}

export type WorkerResponse = { id: number; ok: true; insights: Insights } | { id: number; ok: false; error: string }

export interface InsightsWorker {
  postMessage(message: WorkerRequest): void
  on(event: 'message' | 'error' | 'exit', listener: (value: unknown) => void): unknown
  terminate(): Promise<number>
}

export interface InsightsServiceDeps {
  createWorker: () => InsightsWorker
  timeoutMs?: number
  log?: (message: string) => void
}

interface Pending {
  resolve: (insights: Insights) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

function isWorkerResponse(value: unknown): value is WorkerResponse {
  return typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'number' && typeof (value as { ok?: unknown }).ok === 'boolean'
}

export class InsightsService {
  private worker: InsightsWorker | null = null
  private nextId = 1
  private readonly pending = new Map<number, Pending>()

  constructor(private readonly deps: InsightsServiceDeps) {}

  get(request: InsightsRequest): Promise<Insights> {
    const worker = this.ensureWorker()
    const id = this.nextId++
    return new Promise<Insights>((resolve, reject) => {
      const timer = setTimeout(() => this.reset(worker, 'Insights worker timed out'), this.deps.timeoutMs ?? INSIGHTS_TIMEOUT_MS)
      this.pending.set(id, { resolve, reject, timer })
      worker.postMessage({ id, request })
    })
  }

  dispose(): void {
    if (this.worker) this.reset(this.worker, 'Insights service stopped')
  }

  private ensureWorker(): InsightsWorker {
    if (this.worker) return this.worker
    const worker = this.deps.createWorker()
    worker.on('message', (message) => this.settle(message))
    worker.on('error', (error) => this.reset(worker, messageOf(error)))
    worker.on('exit', () => this.reset(worker, 'Insights worker exited'))
    this.worker = worker
    return worker
  }

  private settle(message: unknown): void {
    if (!isWorkerResponse(message)) return
    const pending = this.pending.get(message.id)
    if (!pending) return
    clearTimeout(pending.timer)
    this.pending.delete(message.id)
    if (message.ok) {
      pending.resolve(message.insights)
    } else {
      this.deps.log?.(message.error)
      pending.reject(new Error(INSIGHTS_FAILED_MESSAGE))
    }
  }

  private reset(worker: InsightsWorker, reason: string): void {
    if (this.worker !== worker) return
    this.worker = null
    this.deps.log?.(reason)
    for (const pending of this.pending.values()) {
      clearTimeout(pending.timer)
      pending.reject(new Error(INSIGHTS_FAILED_MESSAGE))
    }
    this.pending.clear()
    worker.terminate().catch(() => undefined)
  }
}
```

- [ ] **Step 4: Implement the worker entry**

`src/main/insights/insights-worker.ts`:

```ts
import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { messageOf } from '@shared/text'
import { computeInsights } from './compute-insights'
import type { WorkerRequest, WorkerResponse } from './insights-service'

const port = parentPort
if (!port) throw new Error('insights-worker must run in a worker thread')
const { dbPath } = workerData as { dbPath: string }

port.on('message', (message: WorkerRequest) => {
  let response: WorkerResponse
  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    response = { id: message.id, ok: true, insights: computeInsights(db, message.request) }
  } catch (error) {
    response = { id: message.id, ok: false, error: messageOf(error) }
  } finally {
    db?.close()
  }
  port.postMessage(response)
})
```

- [ ] **Step 5: Run the tests, lint, commit**

Run: `npm test -- src/main/insights` (PASS) and `npm run lint`.

```bash
git add src/main/insights/insights-service.ts src/main/insights/insights-service.test.ts src/main/insights/insights-worker.ts
git commit -m "feat: run the insights analysis in a worker thread" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 10: IPC, preload, main wiring and the import dialog history group

**Files:**
- Create: `src/main/env.d.ts`
- Modify: `src/shared/ipc-channels.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/main/ipc/register-ipc.ts`, `src/main/index.ts`, `src/renderer/src/components/import/wispr-import-dialog.tsx`

- [ ] **Step 1: Channel and API**

`src/shared/ipc-channels.ts`: add `insightsGet: 'insights:get',` before `navigateSettings`.

`src/shared/api.ts`: import `InsightsPeriod, InsightsView` and add to `TranscriptorApi` after `transforms`:

```ts
  insights: {
    get(period: InsightsPeriod): Promise<InsightsView>
  }
```

`src/preload/index.ts`: after `transforms`:

```ts
  insights: {
    get: (period) => ipcRenderer.invoke(IPC.insightsGet, period)
  },
```

- [ ] **Step 2: IPC handlers**

In `src/main/ipc/register-ipc.ts`:
- import `type InsightsView` from `@shared/types`;
- `IpcDeps` gains `getInsights: (period: unknown) => Promise<InsightsView>` and `onHistoryChanged: () => void`;
- in the `wisprImportApply` handler, after the transforms line: `if (result.history > 0) deps.onHistoryChanged()`;
- add `ipcMain.handle(IPC.insightsGet, (_event, period: unknown) => deps.getInsights(period))`.

- [ ] **Step 3: Worker typings**

Create `src/main/env.d.ts`:

```ts
/// <reference types="electron-vite/node" />
```

- [ ] **Step 4: Main wiring**

In `src/main/index.ts`:
- `import createInsightsWorker from './insights/insights-worker?nodeWorker'`, `import { InsightsService } from './insights/insights-service'`, `import { isInsightsPeriod } from '@shared/insights'`, and `existsSync` from `node:fs` if not yet imported;
- replace `openDatabase(join(userData, 'transcriptor.db'))` with a `const dbPath = join(userData, 'transcriptor.db')` and `openDatabase(dbPath)`;
- next to `stopRetentionTimer`, add a module variable `let stopInsights: (() => void) | null = null`, and call `stopInsights?.()` in the existing `before-quit` handler next to `stopRetentionTimer?.()`;
- after the stores are created:

```ts
  const insights = new InsightsService({
    createWorker: () => createInsightsWorker({ workerData: { dbPath } }),
    log: (message) => console.error(`[insights] ${message}`)
  })
  stopInsights = () => insights.dispose()
```

- pass to `registerIpc`:

```ts
    onHistoryChanged: () => mainWindow.webContents.send(IPC.historyChanged),
    getInsights: async (period) => {
      if (!isInsightsPeriod(period)) throw new Error('Invalid period')
      const { fillerWords, typingWpm } = settingsStore.get()
      return {
        insights: await insights.get({ period, now: new Date().toISOString(), fillerWords, typingWpm }),
        wisprAvailable: existsSync(join(wisprDataDir(), 'flow.sqlite'))
      }
    },
```

- [ ] **Step 5: History group in the import dialog**

In `src/renderer/src/components/import/wispr-import-dialog.tsx`:
- import `formatHistoryDetail, formatHistoryLabel` from `@renderer/lib/format-import-result`;
- add `const [importHistory, setImportHistory] = useState(false)`; in the preview `then`, `setImportHistory(loaded.history !== null && loaded.history.newCount > 0)`;
- `apply({ ..., style: importStyle, history: importHistory })`;
- `nothingSelected` also requires `!importHistory`;
- the "Nothing to import." condition also requires `(preview.history === null || preview.history.newCount + preview.history.importedCount + preview.history.skippedCount === 0)`;
- after the Style group:

```tsx
        {preview.history !== null && preview.history.newCount + preview.history.importedCount + preview.history.skippedCount > 0 && (
          <Group title="Dictation history">
            <ImportItem
              testId="wispr-import-history"
              label={formatHistoryLabel(preview.history)}
              detail={formatHistoryDetail(preview.history)}
              status={preview.history.newCount > 0 ? 'new' : 'exists'}
              reason={null}
              checked={importHistory}
              onToggle={() => setImportHistory((value) => !value)}
            />
          </Group>
        )}
```

- [ ] **Step 6: Lint, build, test**

Run: `npm run lint`, `npx electron-vite build` (expected: the build output lists an `insights-worker` chunk under `out/main`), `npm test`.
Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add src/main/env.d.ts src/shared/ipc-channels.ts src/shared/api.ts src/preload/index.ts src/main/ipc/register-ipc.ts src/main/index.ts src/renderer/src/components/import/wispr-import-dialog.tsx
git commit -m "feat: wire insights over ipc and offer wispr history in the import dialog" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 11: Insights formatting helpers

**Files:**
- Create: `src/renderer/src/lib/format-insights.ts`, `src/renderer/src/lib/format-insights.test.ts`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { formatChange, formatMinutes, formatNumber, formatPeak, formatRate, formatSaved } from './format-insights'

describe('numbers', () => {
  it('groups thousands', () => {
    expect(formatNumber(425533)).toBe('425,533')
  })

  it('shows small minute totals with one decimal', () => {
    expect([formatMinutes(0.23), formatMinutes(3704.9)]).toEqual(['0.2', '3,705'])
  })
})

describe('time saved', () => {
  it('shows hours and minutes', () => {
    expect(formatSaved(200)).toBe('3 h 20 min')
  })

  it('shows only minutes under an hour', () => {
    expect(formatSaved(45.4)).toBe('45 min')
  })
})

describe('filler changes', () => {
  it('shows a drop with a minus sign', () => {
    expect(formatChange(-12, '30d')).toBe('−12% vs previous 30 days')
  })

  it('shows a rise with a plus sign', () => {
    expect(formatChange(5, '7d')).toBe('+5% vs previous 7 days')
  })

  it('shows nothing without a comparison', () => {
    expect([formatChange(null, '30d'), formatChange(10, 'all')]).toEqual([null, null])
  })

  it('shows the rate per 100 words', () => {
    expect(formatRate(2.5)).toBe('2.5 per 100 words')
  })
})

describe('peak time', () => {
  it('names the weekday and hour', () => {
    expect(formatPeak({ weekday: 4, hour: 16 })).toBe('You dictate most on Fridays around 16:00')
  })

  it('pads early hours', () => {
    expect(formatPeak({ weekday: 0, hour: 9 })).toBe('You dictate most on Mondays around 09:00')
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- src/renderer/src/lib/format-insights.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

```ts
import { INSIGHTS_PERIOD_LABELS } from '@shared/insights'
import type { InsightsPeriod, PeakTime } from '@shared/types'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export function formatNumber(value: number): string {
  return Math.round(value).toLocaleString('en-US')
}

export function formatMinutes(minutes: number): string {
  return minutes < 10 ? minutes.toFixed(1) : formatNumber(minutes)
}

export function formatSaved(minutes: number): string {
  const total = Math.round(minutes)
  const hours = Math.floor(total / 60)
  return hours > 0 ? `${hours} h ${total % 60} min` : `${total} min`
}

export function formatChange(changePercent: number | null, period: InsightsPeriod): string | null {
  if (changePercent === null || period === 'all') return null
  const sign = changePercent < 0 ? '−' : '+'
  return `${sign}${Math.abs(changePercent)}% vs previous ${INSIGHTS_PERIOD_LABELS[period]}`
}

export function formatRate(per100: number): string {
  return `${per100.toFixed(1)} per 100 words`
}

export function formatPeak(peak: PeakTime): string {
  return `You dictate most on ${WEEKDAYS[peak.weekday] ?? ''}s around ${String(peak.hour).padStart(2, '0')}:00`
}
```

- [ ] **Step 4: Run the tests, lint, commit**

```bash
git add src/renderer/src/lib/format-insights.ts src/renderer/src/lib/format-insights.test.ts
git commit -m "feat: add insights formatting helpers" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 12: The Insights screen

**Files:**
- Create: `src/renderer/src/components/insights/insights-screen.tsx`, `activity-heatmap.tsx`, `hour-bars.tsx`, `filler-words-section.tsx`, `ranked-list.tsx` (all in `src/renderer/src/components/insights/`)
- Modify: `src/renderer/src/components/layout/sidebar.tsx`, `src/renderer/src/App.tsx`

There are no renderer unit tests in this project; the screen is covered by the E2E tests in Task 13.

- [ ] **Step 1: Enable the screen**

`sidebar.tsx`: `Screen` gains `'insights'`; the Insights nav item becomes `{ label: 'Insights', screen: 'insights' }`.
`App.tsx`: import `InsightsScreen` and add `insights: InsightsScreen` to `SCREENS`.

- [ ] **Step 2: `ranked-list.tsx`**

```tsx
import type { JSX } from 'react'

export interface RankedItem {
  label: string
  count: number
}

export function RankedList({ items, testId, empty }: { items: RankedItem[]; testId: string; empty: string }): JSX.Element {
  if (items.length === 0) return <p className="px-4 py-3 text-sm text-muted">{empty}</p>
  return (
    <ul>
      {items.map((item) => (
        <li key={item.label} data-testid={testId} className="flex items-center justify-between gap-4 border-b border-border px-4 py-2 text-sm last:border-b-0">
          <span className="min-w-0 truncate">{item.label}</span>
          <span className="shrink-0 text-muted">{item.count}</span>
        </li>
      ))}
    </ul>
  )
}
```

- [ ] **Step 3: `activity-heatmap.tsx`**

```tsx
import type { JSX } from 'react'
import type { HeatmapDay, HeatmapLevel } from '@shared/types'
import { cn } from '@renderer/lib/cn'

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: 'bg-surface',
  1: 'bg-accent/25',
  2: 'bg-accent/50',
  3: 'bg-accent/75',
  4: 'bg-accent'
}

export function ActivityHeatmap({ days }: { days: HeatmapDay[] }): JSX.Element {
  return (
    <div data-testid="insights-heatmap" className="overflow-x-auto p-4">
      <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
        {days.map((day) => (
          <div
            key={day.date}
            data-testid="heatmap-day"
            title={day.future ? undefined : `${day.date}: ${day.words} words`}
            className={cn('h-2.5 w-2.5 rounded-sm', day.future ? 'bg-transparent' : LEVEL_CLASS[day.level])}
          />
        ))}
      </div>
    </div>
  )
}
```

- [ ] **Step 4: `hour-bars.tsx`**

```tsx
import type { JSX } from 'react'

export function HourBars({ wordsByHour }: { wordsByHour: number[] }): JSX.Element {
  const max = Math.max(1, ...wordsByHour)
  return (
    <div className="flex flex-col gap-1">
      <div className="flex h-16 items-end gap-0.5">
        {wordsByHour.map((words, hour) => (
          <div key={hour} title={`${String(hour).padStart(2, '0')}:00 · ${words} words`} className="flex-1 rounded-sm bg-accent/70" style={{ height: `${Math.max(2, (words / max) * 100)}%` }} />
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
    </div>
  )
}
```

- [ ] **Step 5: `filler-words-section.tsx`**

```tsx
import { useState, type FormEvent, type JSX } from 'react'
import { fillerWordError } from '@shared/insights'
import type { FillerWordStat, InsightsPeriod } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { formatChange, formatRate } from '@renderer/lib/format-insights'

interface FillerWordsSectionProps {
  stats: FillerWordStat[]
  list: string[]
  period: InsightsPeriod
  onChange: (list: string[]) => Promise<void>
}

export function FillerWordsSection({ stats, list, period, onChange }: FillerWordsSectionProps): JSX.Element {
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)

  const add = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    const problem = fillerWordError(draft, list)
    if (problem) {
      setError(problem)
      return
    }
    await onChange([...list, draft.trim()])
    setDraft('')
  }

  return (
    <div className="flex flex-col">
      {stats.map((stat) => {
        const change = formatChange(stat.changePercent, period)
        return (
          <div key={stat.word} data-testid="filler-row" className="flex items-center gap-4 border-b border-border px-4 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{stat.word}</span>
            <span data-testid="filler-count">{stat.count}</span>
            <span className="w-36 text-right text-xs text-muted">{formatRate(stat.per100)}</span>
            {change && <span className="w-44 text-right text-xs text-muted">{change}</span>}
            <Button variant="ghost" aria-label={`Remove ${stat.word}`} data-testid="filler-remove" onClick={() => void onChange(list.filter((item) => item !== stat.word))}>
              ×
            </Button>
          </div>
        )
      })}
      <form onSubmit={(event) => void add(event)} className="flex items-center gap-2 px-4 py-3">
        <Input
          data-testid="filler-input"
          aria-label="Add a filler word"
          placeholder="Add a word or phrase"
          value={draft}
          maxLength={40}
          onChange={(event) => {
            setDraft(event.target.value)
            setError(null)
          }}
          className="w-56"
        />
        <Button type="submit" data-testid="filler-add" disabled={draft.trim() === ''}>
          Add
        </Button>
        {error && (
          <p role="alert" data-testid="filler-error" className="text-xs text-danger">
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
```

Check `src/renderer/src/components/ui/button.tsx` for the available `variant` values before using `ghost`; use the variant the Dictionary row uses for its delete button.

- [ ] **Step 6: `insights-screen.tsx`**

```tsx
import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { INSIGHTS_PERIOD_LABELS, INSIGHTS_PERIODS, isValidTypingWpm } from '@shared/insights'
import { messageOf } from '@shared/text'
import type { AppSettings, InsightsPeriod, InsightsView } from '@shared/types'
import { WisprImportDialog } from '@renderer/components/import/wispr-import-dialog'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { formatMinutes, formatNumber, formatPeak, formatSaved } from '@renderer/lib/format-insights'
import { ActivityHeatmap } from './activity-heatmap'
import { FillerWordsSection } from './filler-words-section'
import { HourBars } from './hour-bars'
import { RankedList } from './ranked-list'

const PERIOD_OPTIONS = INSIGHTS_PERIODS.map((value) => ({ value, label: INSIGHTS_PERIOD_LABELS[value] }))
const NO_DICTATIONS = 'No dictations in this period'

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-medium uppercase tracking-wider text-muted">{title}</h2>
      <div className="rounded-xl border border-border bg-surface/40">{children}</div>
    </section>
  )
}

function StatCard({ label, value, testId }: { label: string; value: string; testId: string }): JSX.Element {
  return (
    <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface/40 px-4 py-3">
      <span className="text-xs text-muted">{label}</span>
      <span data-testid={testId} className="text-2xl font-semibold">
        {value}
      </span>
    </div>
  )
}

export function InsightsScreen(): JSX.Element {
  const [period, setPeriod] = useState<InsightsPeriod>('30d')
  const [view, setView] = useState<InsightsView | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [wpmEpoch, setWpmEpoch] = useState(0)
  const requestCounter = useRef(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const refresh = useCallback(async (): Promise<void> => {
    requestCounter.current += 1
    const request = requestCounter.current
    setLoading(true)
    try {
      const loaded = await window.transcriptor.insights.get(period)
      if (mounted.current && request === requestCounter.current) {
        setView(loaded)
        setError(null)
      }
    } catch (loadError) {
      if (mounted.current && request === requestCounter.current) setError(messageOf(loadError))
    } finally {
      if (mounted.current && request === requestCounter.current) setLoading(false)
    }
  }, [period])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => window.transcriptor.history.onChanged(() => void refresh()), [refresh])

  useEffect(() => {
    window.transcriptor.settings
      .get()
      .then((loaded) => {
        if (mounted.current) setSettings(loaded.settings)
      })
      .catch((loadError: unknown) => setError(messageOf(loadError)))
  }, [])

  const saveSettings = async (patch: Partial<AppSettings>): Promise<void> => {
    try {
      const saved = await window.transcriptor.settings.update(patch)
      if (mounted.current) setSettings(saved.settings)
    } catch (saveError) {
      if (mounted.current) setError(messageOf(saveError))
    }
    await refresh()
  }

  const saveTypingWpm = (raw: string): void => {
    const value = Number(raw)
    if (settings && isValidTypingWpm(value) && value !== settings.typingWpm) void saveSettings({ typingWpm: value })
    else setWpmEpoch((epoch) => epoch + 1)
  }

  const insights = view?.insights ?? null
  const patterns = insights?.patterns ?? null
  const empty = insights !== null && insights.totals.dictations === 0

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Insights</h1>
        <div className="flex items-center gap-3">
          {loading && insights !== null && <span className="text-xs text-muted">Updating…</span>}
          <NativeSelect label="Period" testId="insights-period" value={period} options={PERIOD_OPTIONS} onValueChange={(value) => setPeriod(value as InsightsPeriod)} />
        </div>
      </div>
      {error && (
        <div data-testid="insights-error" className="flex items-center gap-3">
          <div className="flex-1">
            <ErrorBanner message={error} />
          </div>
          <Button data-testid="insights-retry" onClick={() => void refresh()}>
            Try again
          </Button>
        </div>
      )}
      {view !== null && view.insights.importedCount === 0 && view.wisprAvailable && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface/40 px-4 py-3 text-sm">
          <span className="text-muted">Bring your Wispr Flow history into Insights.</span>
          <Button data-testid="insights-import" onClick={() => setImporting(true)}>
            Import from Wispr Flow
          </Button>
        </div>
      )}
      {insights === null ? (
        <p data-testid="insights-loading" className="text-sm text-muted">
          {error === null ? 'Analyzing your dictations…' : ''}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-3">
            <StatCard label="Words" value={formatNumber(insights.totals.words)} testId="insights-words" />
            <StatCard label="Dictations" value={formatNumber(insights.totals.dictations)} testId="insights-dictations" />
            <StatCard label="Minutes recorded" value={formatMinutes(insights.totals.minutes)} testId="insights-minutes" />
            <StatCard label="Average WPM" value={insights.totals.wpm === null ? '—' : String(insights.totals.wpm)} testId="insights-wpm" />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span data-testid="insights-saved">About {formatSaved(insights.totals.savedMinutes)} saved vs typing at</span>
            {settings && (
              <Input
                key={wpmEpoch}
                data-testid="insights-typing-wpm"
                aria-label="Typing speed in words per minute"
                type="number"
                min={10}
                max={200}
                defaultValue={settings.typingWpm}
                onBlur={(event) => saveTypingWpm(event.target.value)}
                className="w-20"
              />
            )}
            <span>WPM</span>
          </div>
          <div className="flex gap-6 text-sm">
            <span data-testid="insights-day-streak">{insights.streaks.days}-day streak</span>
            <span data-testid="insights-week-streak">{insights.streaks.weeks}-week streak</span>
          </div>
          <Section title="Activity">
            <ActivityHeatmap days={insights.heatmap} />
          </Section>
          <Section title="Peak time">
            <div className="flex flex-col gap-3 px-4 py-3 text-sm">
              <p data-testid="insights-peak">{insights.peak === null ? NO_DICTATIONS : formatPeak(insights.peak)}</p>
              {insights.peak !== null && <HourBars wordsByHour={insights.wordsByHour} />}
            </div>
          </Section>
          {patterns && (
            <>
              <Section title="Filler words">
                {settings && (
                  <FillerWordsSection
                    stats={patterns.fillers}
                    list={settings.fillerWords}
                    period={insights.period}
                    onChange={(fillerWords) => saveSettings({ fillerWords })}
                  />
                )}
              </Section>
              <Section title="Phrases you repeat">
                <RankedList items={patterns.phrases.map((item) => ({ label: item.phrase, count: item.count }))} testId="phrase-row" empty={empty ? NO_DICTATIONS : 'No repeated phrases yet'} />
              </Section>
              <Section title="Most used words">
                <RankedList items={patterns.topWords.map((item) => ({ label: item.word, count: item.count }))} testId="top-word-row" empty={NO_DICTATIONS} />
              </Section>
              <Section title="Cleanup">
                <div className="flex flex-col">
                  <p data-testid="insights-cleanup" className="px-4 py-3 text-sm">
                    {patterns.cleanup.removedPercent === null ? NO_DICTATIONS : `Cleanup removed ${patterns.cleanup.removedPercent}% of your words`}
                  </p>
                  {patterns.cleanup.removedWords.length > 0 && (
                    <RankedList items={patterns.cleanup.removedWords.map((item) => ({ label: item.word, count: item.count }))} testId="removed-word-row" empty="" />
                  )}
                </div>
              </Section>
              <Section title="Sentences">
                <p data-testid="insights-sentences" className="px-4 py-3 text-sm">
                  {patterns.sentences === null
                    ? NO_DICTATIONS
                    : `Average sentence: ${patterns.sentences.averageWords} words · ${patterns.sentences.longPercent}% over 30 words`}
                </p>
              </Section>
            </>
          )}
        </>
      )}
      {importing && (
        <WisprImportDialog
          onClose={() => {
            setImporting(false)
            void refresh()
          }}
        />
      )}
    </div>
  )
}
```

With no dictations in the period the filler rows stay, with count 0, so the list remains editable.

- [ ] **Step 7: Lint, build, check in the app**

Run: `npm run lint` and `npx electron-vite build`. Start the app (`npm run dev`), open Insights, change the period, add and remove a filler word.

- [ ] **Step 8: Commit**

```bash
git add src/renderer/src/components/insights src/renderer/src/components/layout/sidebar.tsx src/renderer/src/App.tsx
git commit -m "feat: add the insights screen" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 13: End-to-end tests

**Files:**
- Create: `e2e/insights.spec.ts`

- [ ] **Step 1: Write the tests**

```ts
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createFakeWisprData } from '../src/main/personalization/fake-wispr-data'

const FAKE_TRANSCRIPT = 'Então tipo eu acho que tipo funciona.'
let app: ElectronApplication

function wisprTimestamp(daysAgo: number): string {
  const iso = new Date(Date.now() - daysAgo * 86_400_000).toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)} +00:00`
}

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function retrySeededDictation(window: Page): Promise<void> {
  await window.getByTestId('history-retry').click()
  await expect(window.getByTestId('history-text')).toHaveText(FAKE_TRANSCRIPT)
}

test.beforeEach(async () => {
  const wisprDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-e2e-wispr-')), 'Wispr Flow')
  createFakeWisprData(wisprDir, [], null, {
    history: [
      { id: 'h1', timestamp: wisprTimestamp(1), status: 'formatted', asrText: 'bom dia pessoal', formattedText: 'Bom dia, pessoal.', duration: 2 },
      { id: 'h2', timestamp: wisprTimestamp(2), status: 'formatted', asrText: 'vamos revisar o projeto hoje', formattedText: 'Vamos revisar o projeto hoje.', duration: 3 }
    ]
  })
  app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_E2E_SEED: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: FAKE_TRANSCRIPT,
      TRANSCRIPTOR_WISPR_DATA: wisprDir
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('insights', () => {
  test('shows the words and filler words of a dictation', async () => {
    const window = await getMainWindow(app)
    await retrySeededDictation(window)
    await window.getByTestId('nav-insights').click()
    await expect(window.getByTestId('insights-words')).toHaveText('7')
    await expect(window.getByTestId('filler-row').filter({ hasText: 'tipo' }).getByTestId('filler-count')).toHaveText('2')
  })

  test('adds a filler word and counts it', async () => {
    const window = await getMainWindow(app)
    await retrySeededDictation(window)
    await window.getByTestId('nav-insights').click()
    await window.getByTestId('filler-input').fill('acho que')
    await window.getByTestId('filler-add').click()
    await expect(window.getByTestId('filler-row').filter({ hasText: 'acho que' }).getByTestId('filler-count')).toHaveText('1')
  })

  test('imports the Wispr Flow history', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-insights').click()
    await expect(window.getByTestId('insights-words')).toHaveText('0')
    await window.getByTestId('insights-import').click()
    await window.getByTestId('wispr-import-apply').click()
    await expect(window.getByTestId('wispr-import-result')).toHaveText('Imported 0 words, 0 snippets and 2 dictations.')
    await window.getByTestId('wispr-import-close').click()
    await expect(window.getByTestId('insights-words')).toHaveText('8')
  })
})
```

`createFakeWisprData` with `otherStyle: null` writes no `config.json`; the importer then offers no Style group. If the dialog shows empty Words/Snippets groups (known), the test still works.

- [ ] **Step 2: Run the E2E suite**

Run: `npm run test:e2e`
Expected: all specs pass (on a cold first run the history spec can hit a worker teardown timeout after passing; rerun once).

- [ ] **Step 3: Commit**

```bash
git add e2e/insights.spec.ts
git commit -m "test: cover insights end to end" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 14: Full verification and the manual checklist

- [ ] **Step 1: Run every check**

```bash
npm run lint
npm test
npx electron-vite build
npm run test:e2e
```

All must pass.

- [ ] **Step 2: Update the spec status** to `approved design, implemented` and note any design change made during review. Commit:

```bash
git add docs/specs/2026-11-11-phase-4-insights-design.md
git commit -m "docs: mark the phase 4A spec as implemented" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

- [ ] **Step 3: Manual checklist for the user (PT-BR)**

1. Abra o Transcriptor (`npm run dev`) e clique em **Insights** no menu lateral: a tela abre e o item não mostra mais "Soon".
2. Com o período em **30 days**, confira se Words e Dictations batem com o que você ditou no Transcriptor desde ontem.
3. Feche o Wispr Flow. Na nota do Insights, clique em **Import from Wispr Flow**: o grupo "Dictation history" mostra o total de ditados e o período, e só esse grupo vem marcado. Importe.
4. Confira que a pasta `%APPDATA%\Wispr Flow` não mudou (data de modificação do `flow.sqlite` igual à de antes).
5. Escolha **All time**: os totais de palavras e a média de PPM aparecem.
6. Abra o import de novo: o grupo mostra "0 dictations" e o total como "already imported" (nada é importado duas vezes).
7. A tela de **Dictation** continua mostrando só os ditados do Transcriptor.
8. O mapa de calor mostra os dias com ditados preenchidos; passe o mouse num quadrado e veja a data e as palavras.
9. Horário de pico: a frase aparece e as barras por hora fazem sentido com a sua rotina.
10. Adicione a muleta "pois é" e remova "sabe": a lista e as contagens mudam na hora. Tente adicionar "NE" e veja o erro "Already in the list".
11. Troque a velocidade de digitação para 60 e saia do campo: o tempo economizado diminui. Digite 5 e saia: o valor volta ao anterior.
12. Troque entre 7 days, 30 days, 12 months e All time: as variações das muletas ("vs previous …") aparecem, menos em All time.
13. Com **All time** selecionado, troque o período e, enquanto aparece "Updating…", faça um ditado em outro app: o ditado funciona normalmente.
14. Faça um ditado novo com a tela de Insights aberta: os números atualizam sozinhos.
