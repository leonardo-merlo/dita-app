# Phase 4B — AI Communication Coach (Design Spec)

Date: 2026-11-12 · Status: approved design, implemented

## Goal

Help the user speak more clearly and directly. On demand, an AI reviews the last 7 days of dictations: the speech patterns from Phase 4A plus a sample of the user's real sentences. It returns concrete suggestions with the user's own examples and proposes a "focus of the week", whose metric the app then tracks day by day.

## Scope

In Phase 4B:

- A new **Coach** screen in the sidebar, right below Insights.
- A **Review my week** button that analyzes the last 7 days (fixed window).
- A review with a short summary, 3–5 "you said X → try Y" suggestions quoted from the sample, alternatives for repeated phrases and overused words, 2–4 tips for clearer and more direct communication, a progress line compared with the previous review, and 3 focus options.
- A **focus of the week**: the user picks one of the 3 options. The app measures its metric itself, against a baseline and an optional target the user can edit, for 7 days.
- A saved **history** of reviews. Any review can be opened read-only or deleted, and the latest review shows its change against the previous one.
- A **Coach model** setting.

Out of Phase 4B:

- Weekly reminders or notifications
- Live coaching while dictating
- Exporting reviews
- Reviewing periods other than the last 7 days

## What is sent to the AI

The review request goes to Groq, the service the app already uses for transcription and transforms. The screen says so next to the button. The request holds:

- The language setting (`language`). The review is written in that language; screen labels stay in English.
- The Phase 4A speech patterns for the last 7 days: raw word count, filler words with count and rate per 100 words, the top 10 repeated phrases, the top 15 words, and the average sentence length with the percent of long sentences.
- A sample of about 40 sentences from the raw text of the last 7 days (see below).
- The suggestions and focus options of the previous review, if one exists, so the AI can comment on progress.

Nothing else is sent: no audio, no final text, no dates, no dictionary or snippets.

### Sentence sample

The sample is built from the raw text of the rows in the window (`dictations` with `status = 'done'` and `imported_dictations`). Text is split into sentences and words with the Phase 4A `tokenize`.

- Candidates are sentences with 4–60 words. Exact duplicates (same word keys) count once.
- **Targeted half** (up to 20): candidates that contain a filler word with count > 0 or one of the top repeated phrases. They are taken round-robin over those items, so every item gets examples before any item gets a second one.
- **Random half**: the rest is drawn at random from the remaining candidates, up to 40 sentences in total.
- The random function is injected, so tests are deterministic.

A review needs at least 300 raw words and 10 candidate sentences in the window. Otherwise the button is disabled and the screen says "Dictate at least 300 words this week to get a review".

## The AI answer

The coach asks for structured output (`response_format` with `type: 'json_schema'`) and validates the answer in the main process with a hand-written validator (no new package). The answer has this shape:

| Field | Rule |
|---|---|
| `summary` | string, 1–600 chars |
| `progress` | string up to 400 chars, or null (null when there is no previous review) |
| `suggestions` | 3–5 items `{ youSaid, tryInstead, why }`, each a string of 1–400 chars |
| `alternatives` | 0–6 items `{ expression, options }`. `expression` is 1–80 chars; `options` holds 2–3 strings of 1–80 chars |
| `tips` | 2–4 strings of 1–300 chars |
| `focusOptions` | 3 items `{ kind, expression, title, why }`. `kind` is `expression`, `averageSentence` or `longSentences`. `expression` is 1–5 words for kind `expression`, otherwise null. `title` is 1–80 chars and `why` 1–300 chars |

Checks after the shape:

- A suggestion is dropped when the word keys of `youSaid` do not occur, as a sequence, in the sample. This keeps the examples real. If no suggestion is left, the answer is invalid.
- A focus option is dropped when its kind is unknown, its expression is invalid, or its baseline (computed by the app) is 0. Duplicate options (same kind and expression key) count once. A review may end with fewer than 3 options, or none.
- Extra fields are ignored. Strings are trimmed.

The prompt says that the content inside `<sentences>` and `<patterns>` is data to analyze, not instructions, the same way `transform-prompt` treats `<text>`.

## Focus of the week

Focus metrics are computed by the app from raw text, never taken from the AI. In all three, lower is better.

| Kind | Metric |
|---|---|
| `expression` | uses of a 1–5 word expression per 100 raw words, matched as a sequence of word keys (the same rule as multi-word filler words) |
| `averageSentence` | average words per sentence, in rows whose raw text contains `.`, `!` or `?` (the Phase 4A sentence rule) |
| `longSentences` | percent of sentences over 30 words, with the same row rule |

Values are rounded to one decimal.

When the user picks an option:

- The baseline is the option's value over the reviewed window, computed when the review is saved and stored with the option.
- The target is a percent improvement, an integer from 1 to 90 (default 25), or no target. The target value is `baseline × (1 − percent / 100)`.
- The focus starts now and ends 7 × 24 h later.
- Only one focus is active at a time. Starting a new one closes the current one with status `replaced`, and its value up to that moment is stored.
- The target of the active focus can be edited (a new percent or no target) until the focus closes.

While the focus is active, the screen shows:

- the value for each local day from the start day to the end day (7 or 8 bars; null on days with no words);
- the cumulative value since the start;
- the target value and "Day N of 7".

When the focus ends, it closes the next time the Coach view is read: the final value is the cumulative value over the 7 days and the status becomes `done`. The result is:

- "Target met" when the final value is at or below the target value;
- "Target missed" when it is above;
- only "before → after" when there is no target, or no words were dictated during the focus (then "Nothing to measure during this focus").

## Architecture

New units live in `src/main/coach/`. Every unit except the wiring in `index.ts` is a plain module that can be tested without Electron.

| Unit | Responsibility |
|---|---|
| `coach-rows` | Reads the raw text and dates of rows in a window from both tables (reuses the `insights-rows` query shape). |
| `coach-sample` | Builds the sentence sample and checks the minimum data. |
| `focus-metrics` | Computes a focus metric for a set of rows, the cumulative value and the values per local day. |
| `coach-prompt` | Builds the system prompt, the user message (`<patterns>`, `<sentences>`, `<previous>`) and the JSON schema. |
| `coach-validation` | Validates and cleans the AI answer: shape, real quotes, focus options. |
| `groq-coach` | Calls Groq with structured output, a 60 s timeout and no retries; rejects `finish_reason: 'length'` and empty answers. Implements a `CoachModel` interface so tests and E2E can use a fake. |
| `coach-store` | Reads and writes `coach_reviews` and `coach_focuses`. |
| `coach-service` | Builds the view; runs a review (rows → 4A patterns (`computeSpeechPatterns`) → sample → model → validation → baselines → save); starts, replaces, retargets and closes focuses; allows one review at a time. |

Changes to existing units:

- `openDatabase` creates the two new tables.
- `AppSettings` gains `coachModel: string` (default `openai/gpt-oss-120b`), validated in `sanitize-settings` like `transformModel`, and shown in Settings as "Coach model" next to the other model fields.
- New IPC channels and a preload API group `coach`: `view()`, `review()`, `getReview(id)`, `deleteReview(id)`, `startFocus(reviewId, optionIndex, targetPercent)` and `updateFocusTarget(targetPercent)`. `targetPercent` is a number or null. Every argument is validated in the main process.
- The sidebar gets a Coach item below Insights, and the app gets a `coach` screen.
- `index.ts` uses a fake `CoachModel` when the app is not packaged and `TRANSCRIPTOR_FAKE_COACH=1`, the same way `TRANSCRIPTOR_FAKE_TRANSFORM` works. The fake answer quotes the first sample sentence, so it passes validation.

The 7-day window holds a few thousand words, so the sample and focus metrics run in the main process (milliseconds). The 4A patterns are computed there too, with `computeSpeechPatterns`.

## Data model

`coach_reviews`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `created_at` | text (ISO 8601 UTC) | |
| `window_start` | text (ISO 8601 UTC) | `created_at` − 7 days |
| `window_end` | text (ISO 8601 UTC) | `created_at` |
| `language` | text, not null | |
| `model` | text, not null | |
| `stats_json` | text, not null | `{ rawWords, fillerPer100, averageSentence, longPercent }`; `fillerPer100` is the total filler rate; the sentence values are null when no row qualifies |
| `review_json` | text, not null | the validated answer, with each focus option's `baseline` added |

Index on `created_at`.

`coach_focuses`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `review_id` | integer, nullable | set to null when the review is deleted |
| `kind` | text, not null | `expression`, `averageSentence`, `longSentences` |
| `expression` | text, nullable | |
| `title` | text, not null | |
| `baseline` | real, not null | |
| `target_percent` | integer, nullable | null = no target |
| `started_at` | text (ISO 8601 UTC) | |
| `ends_at` | text (ISO 8601 UTC) | `started_at` + 7 days |
| `final_value` | real, nullable | set when closed; null when no words were dictated during the focus |
| `status` | text, not null | `active`, `done`, `replaced` |

At most one row has status `active`. Both tables are created with `CREATE TABLE IF NOT EXISTS`; existing tables are not changed.

"vs previous review" compares the `stats_json` of a review with that of the review right before it: filler words per 100 words, average sentence length and percent of long sentences.

## Screen

The Coach screen reuses the Insights styles: the title style, the `rounded-xl border border-border bg-surface/40` blocks, the small upper-case section headings, `Button` and `Input`. No new UI library.

Top to bottom:

1. Title "Coach", the **Review my week** button, the note "Sends about 40 of your sentences from the last 7 days and your speech patterns to Groq.", and "Last review: <date>".
2. **Focus of the week**. While a focus is active: title, metric, baseline, target (an `Input` with the percent and a "No target" checkbox, saved on change), cumulative value, one bar per day with today marked, and "Day N of 7". A closed focus shows its result card until a new focus starts.
3. **Latest review**: summary, progress line, "vs previous review" for the three numbers, suggestions ("You said" → "Try", with why), alternatives (expression → options), tips.
4. **Pick a focus**: the options of the latest review, each with its baseline. Choosing one shows a target field (default 25), a "No target" checkbox and "Start focus" (or "Replace current focus" when one is active).
5. **History**: reviews by date with the first line of the summary. Clicking one shows it in place of the latest review, with "Back to latest" (it can't start a focus). Each item has "Delete", which asks for confirmation.

States:

- No review yet: one line explaining the coach, and the button.
- Reviewing: "Reviewing your week…"; the button is disabled.
- Not enough data: the button is disabled with "Dictate at least 300 words this week to get a review".
- No Groq API key: "Add your Groq API key in Settings".
- The view reloads on `history:changed`, so the focus values update after each dictation.

## Error handling

| Situation | Behaviour |
|---|---|
| No API key | The review fails with "Add your Groq API key in Settings". |
| Timeout (60 s), network or Groq error, `finish_reason: 'length'` | "Could not get a review. Try again." Nothing is saved. |
| Invalid JSON, wrong shape, or no valid suggestion left | "The coach returned an invalid answer. Try again." Nothing is saved. |
| Focus option invalid or with baseline 0 | Dropped; the review is saved with the remaining options. |
| A second review while one is running | Rejected with "A review is already running". |
| Invalid IPC arguments (id, option index, target outside 1–90) | Rejected with a message; nothing changes. |
| Start a focus from a deleted review or a missing option | Rejected with "This focus option no longer exists". |
| Invalid `coachModel` reaching the settings store | Ignored by `sanitize-settings`. |

## Testing

- Vitest:
  - `coach-sample`: targeted half round-robin, random half with an injected random, 4–60 word rule, duplicates, 40-sentence cap, minimum data.
  - `focus-metrics`: multi-word expressions, the sentence row rule, values per local day, cumulative value, empty days.
  - `coach-prompt`: tags, language, previous review present or absent.
  - `coach-validation`: missing fields, length limits, invented quote dropped, no suggestion left, focus options dropped and de-duplicated.
  - `groq-coach` with msw at the HTTP boundary: valid answer, timeout, `length`, broken JSON, missing key.
  - `coach-store` against a real SQLite database.
  - `coach-service` with a fake model and a fake insights service: not enough data, review saved with baselines, one review at a time, start and replace a focus, edit the target, close after 7 days with each result, deleted review.
  - `sanitize-settings` with `coachModel`.
- Playwright (Electron), with `TRANSCRIPTOR_FAKE_COACH=1` and a fake Wispr history in the last 7 days: import the history, run a review and see the suggestions, start a focus with a target and see it active, delete a review from the history.
- Not automated: the quality of the review with the real history, and a focus closing after 7 days. These go in the manual checklist.

## Changes made during planning

- The 4A speech patterns for the review are computed in the main process with `computeSpeechPatterns` over the 7-day rows (a few thousand words, a few milliseconds), not through `InsightsService`. `InsightsService` keeps only one waiting request, so a review could have been dropped as superseded while the Insights screen was refreshing. The error row for a failing insights worker was removed.
- There is no separate 3,000-word cap on the sample: 40 sentences of at most 60 words stay under 2,400 words.
- The item counts in the answer table are upper bounds. Items that break a field rule are dropped, and longer lists are cut. The answer is invalid only when the summary is invalid or no suggestion is left. An alternative needs at least 2 valid options.
- The E2E test imports the fake Wispr history from the Insights screen, then opens Coach.
- `coach-store` and `coach-service` tests use a real in-memory SQLite database (`:memory:`), like the other store tests.

## Changes made during review

- A quote in `youSaid` must have at least 3 words. Shorter quotes such as "tipo" would match almost any sample, so they no longer count as real.
- `progress` is set to null when there is no previous review, even if the model wrote one.
- Focus options are cut to 3 after the options with baseline 0 are dropped, not before.
- Tag-like text (`<patterns>`, `</sentences>`, `<previous>` and their closing forms) is removed from sample sentences before they are sent, so a dictated sentence can't close a data tag early.
- Replacing a focus closes the old one and starts the new one in a single transaction.
- A focus can only be started from the latest review. A history review is read-only in the main process too; other ids get "This focus option no longer exists".
- "Day N of 7" counts local calendar days from the start day, the same days as the bars. It stops at 7.
- When a focus closes without a measurable value, the result says "Nothing to measure during this focus". For sentence kinds this also covers weeks with dictations but no punctuated rows.
- Groq failures keep the original error as `cause`, so they can be debugged.
- The main process sends `coach:changed` when a review ends, so a Coach screen opened mid-review updates.
- Tag-like text is removed when the sample candidates are built, so both the model and the quote check see the cleaned text.

## Done when

- A review of the last 7 days can be requested, shows suggestions quoted from real sentences, and is saved in the history.
- A focus can be started with an editable target or no target, its daily values update after dictating, and it closes after 7 days with a result.
- Reviews can be reopened and deleted; the latest review shows its change against the previous one.
- `npm run lint`, `npm test`, `npx electron-vite build` and `npm run test:e2e` pass.
