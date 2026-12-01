# Phase 4A — Insights (Design Spec)

Date: 2026-11-11 · Status: approved design, implemented

## Goal

Show how much the user dictates and how they speak, so they can track their usage and improve their communication. Phase 4A covers the numbers and the speech patterns that can be measured without AI. Phase 4B (a separate spec) adds an AI communication coach on top of these patterns.

## Scope

In Phase 4A:

- **Usage numbers** for a chosen period: words, dictations, minutes recorded, average words per minute (WPM)
- **Time saved** compared with typing at an editable speed (default 40 WPM)
- **Streaks**: days in a row and weeks in a row with at least one dictation
- **Activity heatmap**: words per day over the last 12 months
- **Peak time**: the weekday and hour with the most words, plus words per hour
- **Speech patterns** from what the user actually said (the raw transcript): filler words (an editable list), repeated phrases, most used words, how much the cleanup removed, and sentence length
- **Import dictation history from Wispr Flow**: every successful Wispr dictation with its text, stored apart from the Dictation history and used only by Insights
- **Period selector**: 7 days, 30 days, 12 months, All time

Out of Phase 4A:

- The AI coach and a "focus of the week" (Phase 4B)
- Deleting imported history
- Stats per app (Transcriptor does not record the target app)
- Exporting insights
- Showing imported Wispr dictations on the Dictation screen

## What Wispr Flow keeps locally

Checked read-only on this PC (`flow.sqlite` opened as `file:...?immutable=1`, `readOnly: true`; `config.json` only read):

- `flow.sqlite`, table `History`: one row per dictation. Columns used here: `transcriptEntityId` (unique id), `timestamp` (UTC text such as `2026-11-10 18:25:51.509 +00:00`), `duration` (seconds), `status`, `asrText` (raw transcript), `formattedText` (after Wispr's cleanup). Rows that succeeded have status `formatted` or `raw_transcript`.
- Also in `History` but not imported: `audio`, `screenshot`, `app`, `url`, `speechDuration`, `numWords`, `detectedLanguage`, `numWordsCorrected`, `numDictionaryReplacements`.
- `flow.sqlite`, table `UsageOutbox`: an upload queue, empty here. Not used.
- `config.json`, `prefs.cache.statistics`: a cache of server-computed totals (week streak, total words, average WPM, words this week). Not used; Insights recomputes from the rows.
- `config.json`, `voiceProfile`: AI-generated insights from Wispr's server (a "superpower" title, peak time, catch phrase, most used word). Not imported; Phase 4B covers AI insights.

## Architecture

The numbers come from SQL rows; the speech patterns need text processing over up to hundreds of thousands of words. To keep the main process free (it listens for the dictation hotkeys), the analysis runs in a Node **worker thread**, created with electron-vite's `?nodeWorker` import. The worker opens its own read-only connection to `transcriptor.db` (WAL mode allows a reader next to the main writer), computes everything and posts the result back.

New units live in `src/main/insights/`. Every unit except the worker entry is a plain module that can be tested without Electron.

| Unit | Responsibility |
|---|---|
| `insights-rows` | Reads the rows Insights needs from both tables: metadata for all rows (date, duration, words) and text for the chosen and the previous period. |
| `tokenize` | Splits text into sentences and words; each word has its display form (lower case) and a key (`foldText`, so case and accents are ignored). |
| `stopwords` | A fixed list of common Portuguese and English words ignored by the phrase and word rankings. |
| `usage-stats` | Totals, WPM, time saved, peak time, heatmap and streaks from row metadata. |
| `speech-patterns` | Filler words, repeated phrases, most used words, cleanup removal and sentence length from row text. |
| `compute-insights` | Builds the period windows and combines `usage-stats` and `speech-patterns` into one `Insights` result. |
| `insights-worker` | Worker entry: receives a request, opens the database read-only, calls `compute-insights`, posts the result or an error. |
| `insights-service` | Main process: keeps one worker, sends requests, waits at most 20 s, recreates the worker after a failure or timeout. The worker is created through an injected factory, so tests use a fake. |

Changes to existing units:

- `openDatabase` creates the `imported_dictations` table.
- `foldText` and `normalizeKey` move to `src/shared/normalize.ts` so the renderer can validate filler words with the same rule; `src/main/personalization/normalize.ts` re-exports them.
- `AppSettings` gains `fillerWords: string[]` and `typingWpm: number`, validated in `sanitize-settings`.
- `WisprImporter` also reads `History` and returns a `history` group; `WisprImportSelection` gains `history: boolean`; `WisprImportResult` gains `history: number`. `createFakeWisprData` can write `History` rows.
- The import dialog shows a "Dictation history" group with one checkbox.
- A new `ImportedDictationStore` (in `src/main/storage/`) inserts imported rows and lists their external ids.
- New IPC channel `insights:get` and a preload API group `insights` (`get(period)`); the period is validated in the main process. The result also says whether a Wispr Flow data folder exists.
- The sidebar enables Insights; only Notetaker stays "Soon".

## Data model

`imported_dictations`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `source` | text, not null | `wispr` |
| `external_id` | text, not null | Wispr's `transcriptEntityId`; `UNIQUE (source, external_id)` so a second import adds nothing twice |
| `created_at` | text (ISO 8601 UTC) | from Wispr's `timestamp` |
| `duration_ms` | integer, not null | `round(duration * 1000)`, 0 when missing |
| `word_count` | integer, not null | `countWords(final_text)`, the same rule as `dictations` |
| `raw_text` | text, not null | `asrText`, or `formattedText` when `asrText` is empty |
| `final_text` | text, not null | `formattedText`, or `asrText` when `formattedText` is empty |
| `imported_at` | text (ISO 8601) | |

Index on `created_at`. Created with `CREATE TABLE IF NOT EXISTS` in `openDatabase`.

Rows used by Insights:

- `dictations` with `status = 'done'`.
- All `imported_dictations` rows.

Settings:

| Key | Default | Valid |
|---|---|---|
| `fillerWords` | `tipo`, `né`, `então`, `aí`, `basicamente`, `na verdade`, `assim`, `sabe`, `enfim`, `meio que` | an array of at most 50 strings; each trimmed, 1–40 chars, at least one letter; no two with the same `normalizeKey` |
| `typingWpm` | `40` | integer 10–200 |

Dates are stored in UTC. Days, weeks and hours are computed in the PC's local time zone when the insights are computed. Weeks start on Monday.

## Import from Wispr Flow

- Same source folder, override and read-only rules as Phases 2 and 3.
- Preview reads `transcriptEntityId`, `timestamp`, `status` and whether the texts are empty, for rows with status `formatted` or `raw_transcript`. It shows one group "Dictation history" with one checkbox: "N dictations, MMM YYYY – MMM YYYY · M already imported · K skipped". The checkbox is disabled when nothing is new.
- Skipped: both texts empty, or a timestamp that cannot be parsed. The timestamp format is `YYYY-MM-DD HH:MM:SS(.fff) ±HH:MM`; it is converted to ISO 8601 UTC.
- Already imported: `external_id` already in `imported_dictations` for source `wispr`.
- Apply inserts the new rows in the same transaction as the other groups.
- Missing `History` table, or a missing column → the group is not offered; the other groups still work.
- After an import with `history > 0`, the main process sends `history:changed`, so Dictation and Insights refresh.
- Imported dictations never appear on the Dictation screen and are not touched by audio retention.

## Analysis

Periods are rolling windows ending now: `7d` = last 7 × 24 h, `30d`, `12m` = 365 days, `all` = everything. The previous period is the window of the same length right before it (none for `all`).

**Usage (row metadata, chosen period):**

- Words = sum of `word_count`; Dictations = row count; Minutes recorded = sum of `duration_ms` / 60,000.
- Average WPM = words / minutes recorded, rounded; null when minutes is 0.
- Time saved (minutes) = words / `typingWpm` − minutes recorded, never below 0.
- Peak time: words per (weekday, hour) in local time. The peak is the cell with the most words (ties: earliest weekday from Monday, then earliest hour). `wordsByHour` is the 24 hour totals across weekdays. Null when there are no words.

**Not affected by the period:**

- Heatmap: words per local day for the 53 weeks ending with the current week (Monday to Sunday, 371 days; days after today have no value). Level 0 for no words; otherwise levels 1–4 by quartiles of the non-zero days in the heatmap.
- Day streak: consecutive local days with at least one dictation, counting back from today, or from yesterday when today has none yet. Week streak: the same with weeks.

**Speech patterns (raw text, chosen period):**

Text is split into sentences at `.`, `!`, `?` or `…` followed by a space or the end, and at line breaks, and into words (letters and digits, with inner `'` or `-` kept). Words are compared by key (`foldText`).

- **Filler words**: for each item of `fillerWords` (split into word keys; multi-word items match as a sequence), the count and the rate per 100 raw words. With a previous period: the previous rate and the change in percent; the change is null when the previous rate is 0. Sorted by count, then list order.
- **Repeated phrases**: sequences of 3–5 words inside one sentence that occur at least 3 times and contain at least 2 words that are not stopwords. Counted level by level: a sequence of n + 1 words is only counted if its first n words occur at least 3 times (this keeps memory low). A phrase is dropped when a longer kept phrase contains it with the same count. Top 10 by count (ties: longer first, then alphabetical). Displayed as the most frequent lower-case form.
- **Most used words**: words that are not stopwords, not single-word filler items, at least 2 characters and not only digits. Top 15 by count (ties alphabetical).
- **Cleanup**: over all rows in the period, `removedPercent` = sum of max(0, raw words − final words) / sum of raw words; top 10 removed words = per row, raw word counts minus final word counts (by key), summed. Dictionary and snippet replacements also change the final text, so they can appear here; the effect is small.
- **Sentences**: only rows whose raw text contains `.`, `!` or `?`. Average words per sentence (one decimal) and the percent of sentences over 30 words. Null when no row qualifies.

## Screens

Sidebar: Insights is enabled. The screen reuses the Dictation title style, the `rounded-xl border border-border bg-surface/40` blocks, the small upper-case section headings, `Button`, `Input` and `NativeSelect`. No chart library; the heatmap and hour bars are plain elements styled with `--color-accent` at different opacities.

Top to bottom:

1. Title "Insights" and a `NativeSelect` period (`7 days`, `30 days`, `12 months`, `All time`), default `30 days`.
2. Four number cards: Words, Dictations, Minutes recorded, Average WPM.
3. Time saved: "About X h Y min saved vs typing at [40] WPM", where the WPM is a small `Input` saved on blur (an invalid value returns to the saved one).
4. Streaks: "N-day streak" and "N-week streak".
5. Heatmap: 53 columns × 7 rows; each square has a tooltip with the date and words.
6. Peak time: "You dictate most on Fridays around 16:00" and 24 hour bars for the period.
7. Filler words: each with count, rate per 100 words and the change vs the previous period ("−12% vs previous 30 days"); a field and `Add` button to add one; `×` on each to remove it. Errors (empty, too long, duplicate, list full) are shown inline and nothing is saved.
8. Phrases you repeat: phrase and count.
9. Most used words: word and count.
10. Cleanup: "Cleanup removed X% of your words" and the most removed words.
11. Sentences: "Average sentence: N words · X% over 30 words".

States:

- First load: "Analyzing your dictations…". Later loads keep the current numbers and show "Updating…".
- No rows in the period: the number cards show 0 and the pattern sections say "No dictations in this period". The heatmap and streaks still show.
- No imported history and a Wispr Flow data folder exists: a note with an `Import from Wispr Flow` button that opens the existing dialog.
- The screen recomputes on `history:changed`, when the period changes, and after filler words or typing speed are saved. Only the newest request's answer is used.

## Error handling

| Situation | Behaviour |
|---|---|
| Worker throws, exits or takes more than 20 s | The request fails with "Could not analyze your dictations"; the worker is terminated and a new one is created for the next request. The screen shows the error with a `Try again` button and keeps the last numbers. |
| Invalid period over IPC | Rejected with "Invalid period". |
| Invalid `fillerWords` or `typingWpm` reaching the settings store | Ignored by `sanitize-settings`, like other invalid settings. |
| Wispr `History` missing or unreadable | The history group is not offered. |
| Wispr row with an unparseable timestamp or no text | Skipped and counted in the preview. |

## Testing

- Vitest:
  - `tokenize`: sentences, words with accents, apostrophes and hyphens, keys.
  - `usage-stats`: totals, WPM, time saved floor, peak ties, heatmap range and levels, day and week streaks (today or yesterday, a gap, a week boundary), local time zone.
  - `speech-patterns`: multi-word fillers, previous-period change, phrase level counting and absorption, stopword rule, top words exclusions, cleanup percent and removed words, sentence rules.
  - `compute-insights`: period windows and previous period.
  - `insights-rows` against a real temporary SQLite file with both tables.
  - `insights-service` with a fake worker: answer, error, exit, timeout and recreation.
  - `sanitize-settings` and the shared filler-word validation.
  - `wispr-import` against a fake `flow.sqlite` with `History`: mapping, status filter, skipped rows, already imported, re-import adds nothing, missing table.
- Playwright (Electron): retry the seeded dictation and see its words on Insights; add a filler word and see it listed; import history from a fake Wispr folder and see the totals grow.
- Not automated: the numbers with the real Wispr history, and dictating while a long analysis runs. These go in the manual checklist.

## Changes made during review

- `insights-service` keeps one request in flight and at most one waiting; a newer request replaces the waiting one, which is rejected as superseded (main returns `null` for it, and the screen ignores it). The 20 s timeout starts only when a request is sent to the worker.
- Speech patterns tokenize each row once and fold words through a bounded cache; phrases are counted with numbered windows. "All time" on hundreds of thousands of words takes about 1–2 s instead of ~12 s, with identical results.
- Future heatmap days have 0 words; rows whose date cannot be parsed are skipped by the peak computation.
- When the import dialog is opened from Insights, only the Dictation history group starts selected.
- Settings load errors are shown separately from insights errors, so a failed settings load stays visible.

## Done when

- Insights shows the numbers, streaks, heatmap, peak time and speech patterns for the chosen period.
- The Wispr Flow history on this PC imports once, without changing any Wispr Flow file, and a second import adds nothing.
- Filler words and typing speed can be edited and the numbers update.
- Dictating works normally while Insights is analyzing.
- `npm run lint`, `npm test`, `npx electron-vite build` and `npm run test:e2e` pass.
