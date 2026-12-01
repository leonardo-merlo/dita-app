# Phase 2 — Dictionary, Snippets, Style (Design Spec)

Date: 2026-11-10 · Status: approved design, pending spec review

## Goal

Make dictation output match how the user writes: custom words are spelled right, spoken shortcuts expand into saved text, and one global writing style shapes the cleanup. Existing data from the user's previous dictation tool (Wispr Flow) can be imported from its local files.

## Scope

In Phase 2:

- **Dictionary** — vocabulary words (exact spelling to enforce) and replacements (`btw` → `by the way`), managed manually
- **Snippets** — a spoken trigger phrase (`my email address`) expands into saved text anywhere in a dictation
- **Style** — one global setting: Formal, Casual (default), Very casual
- **Import from Wispr Flow** — read-only import of dictionary words, snippets and style, with a preview
- Sidebar: Dictionary, Snippets and Style become real screens

Out of Phase 2:

- Learning words automatically from the user's edits after paste
- Per-app style (detecting the focused app)
- Free-text style instructions
- Wispr Flow "polish prompts" (belong to Transforms, Phase 3)

## Architecture

The approach is hybrid: the dictionary biases transcription and cleanup through prompts, while every deterministic text change (spelling, replacements, snippets) is applied by code after cleanup. The AI never rewrites snippet text, and everything except Style keeps working when AI cleanup is off.

New units live in `src/main/personalization/`.

| Unit | Responsibility |
|---|---|
| `dictionary-store` | SQLite repository for `dictionary_entries`: list, existence check, create, update, remove (the import creates items inside its own transaction). |
| `snippet-store` | SQLite repository for `snippets`, same operations. |
| `text-rules` | Pure functions. `applyTextRules(text, entries, snippets)`: enforces vocabulary spelling, applies replacements, expands snippets. No I/O. |
| `vocabulary-hint` | Pure function. Builds the Whisper `prompt` string from dictionary entries within a character budget. |
| `cleanup-prompt` | Pure function. Builds the cleanup system prompt from the style, vocabulary and snippet triggers. Replaces the fixed `CLEANUP_SYSTEM_PROMPT`. |
| `wispr-import` | Reads Wispr Flow's local data read-only and returns a preview; applies a selected subset in one transaction. |

Changes to existing units:

- `Transcriber.transcribe(wav, options)` — `TranscribeOptions` gains an optional `prompt: string`. `GroqTranscriber` sends it as the `prompt` parameter; if Groq rejects the request with HTTP 400 and a prompt was sent, it retries once without the prompt. `LocalWhisperTranscriber` passes it as `--prompt`.
- `TextCleaner.clean(raw, context)` — `context` is `{ style, vocabulary: string[], snippetTriggers: string[] }`; the system prompt comes from `cleanup-prompt`. The `acceptCleanedText` safety check stays.
- `DictationController` — new dependency `getPersonalization(): { entries, snippets }`; `style` comes from settings. `process()` builds the hint, transcribes, cleans (if enabled), then runs `applyTextRules`. Retry uses the current dictionary and snippets.
- `AppSettings` gains `style: 'formal' | 'casual' | 'veryCasual'` (default `casual`), validated in `sanitize-settings`. A stored value that is no longer valid (such as the removed `neutral`) falls back to the default.
- New IPC channels and preload API groups `dictionary`, `snippets`, `wisprImport`, all validated in the main process.

## Data model

`dictionary_entries`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `phrase` | text, not null | 1–100 chars, trimmed, at least one letter or digit |
| `phrase_key` | text, not null, unique | normalized `phrase` (lowercase, no accents, separators collapsed); enforces uniqueness ignoring case and accents |
| `replacement` | text, nullable | null = vocabulary word; otherwise 1–100 chars |
| `source` | text, not null | `manual` or `wispr-import` |
| `created_at` | text (ISO 8601) | |
| `updated_at` | text (ISO 8601) | used to pick hint words when over budget |

`snippets`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `trigger_phrase` | text, not null | 1–100 chars, trimmed, at least one letter or digit (`trigger` is an SQL keyword) |
| `trigger_key` | text, not null, unique | normalized `trigger_phrase`, same rule as `phrase_key` |
| `expansion` | text, not null | 1–2,000 chars |
| `source` | text, not null | `manual` or `wispr-import` |
| `created_at` | text | |
| `updated_at` | text | |

Tables are created with `CREATE TABLE IF NOT EXISTS` in `openDatabase`, like Phase 1. `dictations` is unchanged.

## Data flow

1. **Transcribe** — `buildVocabularyHint(entries)` joins vocabulary words and replacement outputs, most recently updated first, up to 600 characters (Groq caps the Whisper prompt at 224 tokens). It is sent as `prompt` to Groq and to local whisper.cpp. No entries → no prompt.
2. **Clean** (only when AI cleanup is on) — the system prompt adds:
   - the style instruction;
   - "Prefer these spellings: …" with the vocabulary words;
   - "Keep these phrases exactly as spoken: …" with the snippet triggers, so the trigger survives until step 3.
3. **Text rules** (always, on the cleaned text or on the raw text when cleanup is off or fails). Three kinds of rule, applied together in a single left-to-right pass:
   - Vocabulary spelling: a vocabulary phrase is rewritten to its stored spelling (`supabase` → `Supabase`).
   - Replacements: `phrase` becomes `replacement`.
   - Snippets: `trigger` becomes `expansion`.
4. **Paste** the result; `final_text` and `word_count` are saved as in Phase 1. `raw_text` keeps the transcription.

Matching rules:

- Case-insensitive and accent-insensitive; the phrase must start and end on word boundaries.
- Between the words of a multi-word phrase, any run of spaces and punctuation (`,` `.` `;` `:` `-`) matches, so `my, email address` still matches `my email address`.
- Separator characters at the start or end of a phrase (`.NET`, `U.S.`, `e.g.`) are required literally, so `.NET` does not match a plain "net" and `U.S.` does not leave a doubled period.
- At the same position, the longer phrase wins, so `my email address` beats `email`. If a snippet trigger and a dictionary phrase are equally long, the snippet wins.
- Output of a rule is never matched again (single pass), so an expansion that contains a vocabulary word is pasted exactly as saved.
- Every occurrence is replaced.
- If the whole dictation, ignoring surrounding whitespace and trailing `.` `!` `?`, is a single snippet trigger, the result is the expansion alone (no added punctuation).

Style instructions:

| Style | Instruction added to the cleanup prompt | Example |
|---|---|---|
| Formal | For professional messages (emails, LinkedIn messages to recruiters): complete sentences, standard capitalization, full punctuation, informal spoken forms written out (`pra` → `para`, `tá` → `está`, `gonna` → `going to`); no added greetings or sign-offs. | "Hey, are you free for lunch tomorrow? I am going to be nearby." |
| Casual | Normal capitalization, light punctuation, relaxed tone; keep the user's words. | "Hey are you free for lunch tomorrow? I'm gonna be nearby" |
| Very casual | All lowercase, minimal punctuation, no trailing period; keep the user's words. | "hey are you free for lunch tomorrow i'm gonna be nearby" |

Style never translates, summarizes or changes meaning; it only changes capitalization, punctuation, register and the spelling of informal spoken forms. A Neutral style (no instruction) existed at first and was removed on 2026-11-11 because it read the same as Casual.

## Screens

The sidebar enables Dictionary, Snippets and Style; Notetaker, Insights and Transforms stay "Soon". New screens reuse the existing primitives (`Button`, `Input`, `NativeSelect`, `Switch`) and the Settings screen's section/row look. No new visual design.

- **Dictionary** — search box; an add row (`Word`, optional `Replace with`, `Add`); list of entries with edit and delete; `Import from Wispr Flow` button.
- **Snippets** — search box; an add row (`Trigger`, multi-line `Expansion`, `Add`); list with edit and delete; `Import from Wispr Flow` button.
- **Style** — four options with their example sentence; the current choice is saved immediately. When AI cleanup is off, a note says "Style needs AI cleanup (Settings)".

Validation errors (empty, too long, duplicate) are shown inline next to the form. Search filters the loaded list in the renderer, ignoring case and accents (the lists are small).

## Import from Wispr Flow

Source: `%APPDATA%\Wispr Flow\` (`app.getPath('appData')` + `Wispr Flow`). Overridable with `TRANSCRIPTOR_WISPR_DATA` for tests; the override is ignored in packaged builds.

Reading (main process only, never writes):

- `flow.sqlite` is opened with `node:sqlite` as `file:///<path>?immutable=1` and `readOnly: true`, so no WAL or SHM files are created or changed.
- Query: `Dictionary` rows with `isDeleted = 0`. Rows with `isSnippet = 0` become dictionary entries (`phrase`, `replacement`); rows with `isSnippet = 1` become snippets (`phrase` → trigger, `replacement` → expansion; `replacementHtml` is ignored). Rows with an empty trigger or expansion, or over the length limits, are listed as skipped with a reason.
- `config.json`: `prefs.user.personalizationStyles.other` maps to the style (`formal` → Formal, `casual` → Casual, `veryCasual` → Very casual; anything else → not offered).

Preview dialog (opened from Dictionary or Snippets):

- Three groups with checkboxes: Words, Snippets, Style. Items that already exist in Transcriptor (same phrase or trigger, ignoring case) are shown as "already exists" and cannot be selected. Everything else starts selected.
- A note: "Close Wispr Flow first to import its latest changes."
- `Import selected` writes the chosen items in one transaction with `source = 'wispr-import'` and updates the style setting if selected (inside the same transaction: `SettingsStore.update` uses a `SAVEPOINT`, so it works alone or nested). The main process re-reads the Wispr data and only accepts keys whose status is `new`; the renderer sends keys, never item contents. The dialog then shows the counts imported.

## Error handling

- Cleanup fails or is rejected by `acceptCleanedText` → the raw text is used, and text rules still run on it.
- Groq returns HTTP 400 when a prompt was sent → one retry without the prompt; other errors keep the Phase 1 fallback to local Whisper.
- Duplicate, empty or too-long dictionary/snippet input → the store throws a validation error; the screen shows it inline; nothing is saved.
- Wispr Flow folder or `flow.sqlite` not found → the dialog shows "Wispr Flow data not found on this PC".
- Wispr database unreadable or schema unexpected (missing `Dictionary` table or columns) → the dialog shows "Could not read Wispr Flow data: <reason>". `config.json` missing or invalid → the Style group is simply not offered.
- Import write fails → the transaction rolls back; nothing is saved; the error is shown.

## Testing

- Vitest:
  - `text-rules`: case and accents, whole words, punctuation between words, longest phrase first, snippet wins ties, repeated occurrences, no re-matching of rule output, whole-dictation snippet.
  - `vocabulary-hint`: ordering and the 600-character budget.
  - `cleanup-prompt`: each style, vocabulary list, snippet triggers, empty lists.
  - `dictionary-store` and `snippet-store` against a real temporary SQLite file (uniqueness ignoring case and accents, validation, ordering).
  - `wispr-import` against a fake `flow.sqlite` built in the test with Wispr's `Dictionary` columns plus a fake `config.json`: mapping, deleted rows skipped, existing items marked, missing files, transaction rollback.
  - `DictationController`: hint reaches the transcriber, context reaches the cleaner, text rules apply with cleanup on and off.
- msw (HTTP boundary): `prompt` is sent to Groq transcription; a 400 with a prompt triggers one retry without it.
- `LocalWhisperTranscriber`: `--prompt` is added to the arguments only when a prompt is given.
- Playwright (Electron): add a word and a snippet, retry the seeded failed dictation with a fake transcript containing the trigger, see the expanded text; import from a fake Wispr folder and see the imported items.
- Manual checklist for the user at the end of the phase.

## Done when

- Dictated custom words come out with the stored spelling.
- Saying a snippet trigger anywhere in a dictation pastes its expansion.
- Changing the Style visibly changes cleaned output.
- Wispr Flow's words, snippets and style import without changing any Wispr Flow file.
- `npm run lint`, `npm test`, `npx electron-vite build` and `npm run test:e2e` pass.
