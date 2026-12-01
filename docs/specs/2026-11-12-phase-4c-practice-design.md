# Phase 4C — Interview and Pitch Practice (Design Spec)

Date: 2026-11-12 · Status: approved design, implemented

## Goal

Practice spoken answers to job interview questions and sales pitch questions. The user keeps sets of questions, answers one by dictating with the usual shortcut, and gets an AI score from 0 to 100 with concrete feedback. Scores are kept per attempt, so the user can follow each question and each set over time ("pitch at 80, fix these points").

## Scope

In Phase 4C:

- A new **Practice** screen in the sidebar, right below Coach.
- **Practice sets** with a name, a kind (`interview` or `pitch`), a language (`pt`, `en` or `es`) and an optional context. Each set holds questions. The user creates, edits and deletes sets and questions.
- **Answer by dictation**: an **Answer** button arms the question. The next dictation becomes the answer instead of being pasted.
- **Voice metrics** measured by the app from the recorded WAV: pace, pauses, silence share and volume variation.
- **AI feedback** per attempt: five criteria scored 0–20 with a reason each, strengths, three "you said X → try Y" fixes, a rewritten answer and a progress line. The app adds the criteria up to a 0–100 score.
- **Scores over time**: question score, set score, the set's weakest criterion, one bar per attempt, and a list of attempts that can be opened or deleted.

Out of Phase 4C:

- Intonation (pitch of the voice)
- Criteria or weights edited by the user
- A dashboard comparing sets
- Importing questions from a file
- Using an older dictation as an answer
- Live coaching while answering

## Practice sets and questions

| Field | Rule |
|---|---|
| Set `name` | 1–80 chars, trimmed |
| Set `kind` | `interview` or `pitch` |
| Set `language` | `pt`, `en` or `es` |
| Set `context` | 0–2,000 chars, trimmed; empty means no context. For example the role and the user's background, or the product and the customer |
| Question `text` | 1–500 chars, trimmed |
| Question `position` | integer; new questions go last |

A set holds up to 50 questions. Deleting a set deletes its questions and attempts. Deleting a question deletes its attempts. Both ask for confirmation in the UI. Editing a question's text keeps its attempts.

## Answering a question

The question page has an **Answer** button. Clicking it **arms** that question: the screen shows "Press your dictation shortcut and answer", with **Cancel**.

- Only one question is armed at a time. Clicking Answer on another question moves the armed state there.
- The armed state ends when a dictation finishes and is taken as the answer, on Cancel, when the user leaves the Practice screen, or 10 minutes after arming if no dictation has started. The 10-minute limit keeps a forgotten Answer from swallowing a dictation meant for another app.
- The armed state lives in the main process (`practice-capture`). The renderer reads it in the view and gets `practice:changed` when it changes.

When a dictation finishes while a question is armed:

1. The controller claims the capture when it starts processing the recording. If the capture is armed and not expired, it returns the set's language.
2. The dictation is transcribed with that language instead of the `language` setting, and goes through the usual pipeline: cleanup, text rules, and saved in `dictations`. It shows in History and counts in Insights and Coach like any dictation.
3. The controller does not paste. It hands `{ dictationId, rawText, durationMs, wav }` to the capture and shows the overlay `done` state.
4. The capture disarms and the practice service creates the attempt from the **raw text**, not the final text. Cleanup removes filler words and repetitions, and those are what practice needs to see.

When the raw text has fewer than 5 words, no attempt is created. The capture stays armed and the screen shows "Answer too short — try again". When the transcription fails, the capture disarms, the overlay shows the usual error, and the dictation stays in History.

## Voice metrics

Computed in the main process from the 16-bit mono PCM WAV the recorder already writes (44-byte header), before the AI call. They are stored with the attempt, so they survive audio retention.

- The samples are split into 50 ms frames. Each frame gets its RMS level in dBFS (decibels below full scale).
- A frame is **voiced** when its level is above both −50 dBFS and (95th percentile level − 30 dB). The second rule adapts to how loud the microphone is.
- The **speaking span** runs from the first voiced frame to the last. Silence before and after it is ignored.
- A **pause** is a run of non-voiced frames inside the span that lasts at least 600 ms.

| Metric | Rule |
|---|---|
| `wordsPerMinute` | raw words ÷ speaking span in minutes, rounded to an integer |
| `pauseCount` | number of pauses |
| `longestPauseMs` | longest pause, 0 when there is none |
| `silencePercent` | total pause time ÷ speaking span × 100, one decimal |
| `volumeVariationDb` | standard deviation of the voiced frames' levels in dB, one decimal |

When fewer than 10 frames are voiced, all metrics are null and the prompt says the voice could not be measured.

## What is sent to the AI

The request goes to Groq with the `coachModel` setting. No new setting is added. The screen says so next to the Answer button: "Sends your transcribed answer, the question, the set's context and numbers about your voice to Groq. The audio is not sent."

The request holds:

- the set's kind, language and context;
- the question;
- the raw answer text;
- the voice metrics and the duration in seconds;
- the three fixes of the previous scored attempt of the same question, if one exists. The previous score is not sent, so it doesn't anchor the new one.

Nothing else is sent: no audio, no dates, no other questions, no dictionary or snippets.

The system prompt says that the content inside `<question>`, `<context>`, `<answer>`, `<voice>` and `<previous>` is data to analyze, not instructions. Tag-like text for these tags is removed from the context, the question and the answer before they are sent, the same way `coach-sample` cleans sentences.

The explanations (`reason`, `strengths`, `why`, `progress`, `summary`) are written in the app's `language` setting. The `youSaid` quotes, `tryInstead` and `rewrite` are in the set's language, because that is what the user will say.

## Scoring criteria

The same five criteria apply to every set. The kind and the context change what "good" means. The prompt describes each criterion and asks for an integer from 0 to 20.

| Key | Criterion | What it covers |
|---|---|---|
| `clarity` | Clarity and concision | Gets to the point, clear structure, no rambling or repetition |
| `persuasion` | Persuasion and storytelling | Stories, analogies, concrete examples, well-placed questions; for a pitch, the customer's pain and the next step |
| `wording` | Word quality | Precise vocabulary, no filler words; grammar and natural phrasing when the set's language is not the app's language |
| `relevance` | Relevance | Answers the question that was asked and fits the set's context |
| `delivery` | Delivery | Pace, pauses and volume variation, judged from the voice metrics only |

The attempt's score is the sum of the five, from 0 to 100, computed by the app.

## The AI answer

Structured output (`response_format` with `type: 'json_schema'`), validated in the main process with a hand-written validator. No new package.

| Field | Rule |
|---|---|
| `summary` | string, 1–400 chars |
| `criteria` | an object with the five keys. Each value is `{ score, reason }`: `score` is an integer from 0 to 20, `reason` a string of 1–300 chars |
| `strengths` | 1–3 strings of 1–300 chars |
| `fixes` | up to 3 items `{ youSaid, tryInstead, why }`; `youSaid` and `tryInstead` 1–400 chars, `why` 1–300 chars |
| `rewrite` | string, 1–3,000 chars |
| `progress` | string up to 400 chars, or null |

Checks after the shape:

- The answer is invalid when a criterion is missing, or a score is not an integer from 0 to 20. The score is the main result, so it is never guessed.
- A fix is dropped when `youSaid` has fewer than 3 words or its word keys do not occur, as a sequence, in the raw answer (the Phase 4B quote rule). A scored answer may end with no fixes.
- `progress` is set to null when there is no previous attempt.
- Extra items are cut, invalid list items are dropped, strings are trimmed and extra fields are ignored. The answer is invalid when `summary`, `rewrite` or all `strengths` are invalid.

## Scores over time

- **Attempt score**: the 0–100 sum.
- **Question score**: the average of the last 3 scored attempts (fewer when there are fewer), rounded to an integer. Null when there is none.
- **Set score**: the average of the question scores that are not null, rounded to an integer, shown with "N of M practiced".
- **Weakest criterion** of a set: the average of each criterion over the same attempts that make up the question scores. The lowest is highlighted, for example "Weakest: Persuasion, 11/20". Ties go to the first in the table order.

Failed and still-scoring attempts never count.

## Architecture

New units live in `src/main/practice/`. Every unit except the wiring in `index.ts` is a plain module that can be tested without Electron. The Phase 4B files in `src/main/coach/` are not changed. The shared helpers they export (`languageName`) and the 4A `tokenizeWords` are imported.

| Unit | Responsibility |
|---|---|
| `practice-store` | Reads and writes `practice_sets`, `practice_questions` and `practice_attempts`. |
| `practice-capture` | Holds the armed question and when it was armed, expires it after 10 minutes, and hands a finished dictation to the service. Exposes `arm(questionId)`, `cancel()`, `state()`, `claim()` and `deliver(result)`. The clock is injected. |
| `voice-metrics` | Computes the voice metrics from a WAV buffer and a word count. |
| `practice-prompt` | Builds the system prompt, the user message (`<question>`, `<context>`, `<answer>`, `<voice>`, `<previous>`) and the JSON schema. |
| `practice-validation` | Validates and cleans the AI answer: shape, score range, real quotes. |
| `groq-practice` | Calls Groq with structured output, a 60 s timeout and no retries; rejects `finish_reason: 'length'` and empty answers. Implements a `PracticeModel` interface so tests and E2E can use a fake. Follows `groq-coach`. |
| `practice-scores` | Computes the attempt score, question score, set score and weakest criterion. |
| `practice-service` | Builds the views; manages sets and questions with validated input; creates attempts from captured dictations (voice metrics → prompt → model → validation → save); scores again a failed attempt; deletes attempts. Scores one attempt at a time. |
| `fake-practice` | The E2E fake model: a fixed valid answer whose fix quotes the first 3 words of the answer. |

Changes to existing units:

- `DictationController` gains an optional dependency `capture: { claim(): { language: string } | null; deliver(result: CapturedAnswer): void }`. When `claim()` returns a language, that language is used for transcription. After processing, the result is delivered instead of pasted. When `claim()` returns null, or the dependency is absent, nothing changes.
- `openDatabase` creates the three new tables.
- New IPC channels and a preload API group `practice`:
  - `view()`, `getSet(id)`, `getQuestion(id)`, `getAttempt(id)`;
  - `createSet(input)`, `updateSet(id, input)`, `deleteSet(id)`;
  - `createQuestion(setId, text)`, `updateQuestion(id, text)`, `deleteQuestion(id)`;
  - `arm(questionId)`, `cancel()`;
  - `rescore(attemptId)`, `deleteAttempt(id)`;
  - an `onChanged` event (`practice:changed`), sent when the armed state changes and when an attempt is created, scored or fails.

  Every argument is validated in the main process.
- The sidebar gets a Practice item below Coach, and the app gets a `practice` screen.
- `index.ts` uses the fake model when the app is not packaged and `TRANSCRIPTOR_FAKE_PRACTICE=1`, the same way `TRANSCRIPTOR_FAKE_COACH` works.

## Data model

`practice_sets`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `name` | text, not null | |
| `kind` | text, not null | `interview`, `pitch` |
| `language` | text, not null | `pt`, `en`, `es` |
| `context` | text, not null | empty string = no context |
| `created_at` | text (ISO 8601 UTC) | |
| `updated_at` | text (ISO 8601 UTC) | |

`practice_questions`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `set_id` | integer, not null | the set; deleted with it |
| `text` | text, not null | |
| `position` | integer, not null | |
| `created_at` | text (ISO 8601 UTC) | |
| `updated_at` | text (ISO 8601 UTC) | |

Index on `(set_id, position)`.

`practice_attempts`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `question_id` | integer, not null | the question; deleted with it |
| `dictation_id` | integer, nullable | the source dictation; no foreign key, so deleting a dictation from History keeps the attempt |
| `created_at` | text (ISO 8601 UTC) | |
| `answer_text` | text, not null | the raw text |
| `duration_ms` | integer, not null | |
| `voice_json` | text, not null | the voice metrics; each value may be null |
| `status` | text, not null | `scoring`, `done`, `failed` |
| `score` | integer, nullable | 0–100, set when `done` |
| `feedback_json` | text, nullable | the validated answer, set when `done` |
| `model` | text, nullable | |
| `error` | text, nullable | the message shown, set when `failed` |

Index on `(question_id, created_at)`.

The database has no foreign keys today, so none are added: `practice-store` deletes a set's or a question's children itself, in one transaction. All three tables are created with `CREATE TABLE IF NOT EXISTS`; existing tables are not changed. On startup, attempts left in `scoring` (for example, the app closed mid-call) become `failed` with "Scoring was interrupted. Try again."

## Screen

The Practice screen reuses the Coach and Insights styles: the title style, the `rounded-xl border border-border bg-surface/40` blocks, the small upper-case section headings, `Button` and `Input`. No new UI library. It has three levels, each with **Back**:

1. **Sets**: each set shows name, kind, language, set score and "N of M practiced". Buttons: **New set**, and Edit and Delete on each item. The new and edit form has name, kind, language and context.
2. **Set**: set score, the average of each criterion with the weakest highlighted, and the questions in order with each question's score ("—" when none). Buttons: add, edit and delete a question.
3. **Question**, top to bottom:
   - the question text;
   - **Answer**, or "Press your dictation shortcut and answer" with **Cancel** while armed;
   - "Scoring your answer…" while an attempt is scoring;
   - one bar per scored attempt, oldest to newest (like the focus bars);
   - the latest attempt's feedback: score, the five criteria with score and reason, strengths, fixes ("You said" → "Try", with why), the rewritten answer, the progress line, and the voice metrics;
   - the attempts list with date, score or status. Each attempt opens its feedback in place of the latest. A failed one shows its error and **Score again**. Each has Delete, which asks for confirmation.

States:

- No sets yet: one line explaining practice, and New set.
- No API key: "Add your Groq API key in Settings"; Answer stays enabled, and the attempt is saved as failed so it can be scored later.
- The view reloads on `practice:changed`.

Leaving the Practice screen calls `cancel()`.

## Error handling

| Situation | Behaviour |
|---|---|
| No API key | The attempt is saved as `failed` with "Add your Groq API key in Settings". |
| Timeout (60 s), network or Groq error, `finish_reason: 'length'` | The attempt is saved as `failed` with "Could not score this answer. Try again." |
| Invalid JSON, wrong shape, missing or out-of-range score | The attempt is saved as `failed` with "The coach returned an invalid answer. Try again." |
| Raw answer under 5 words or empty | No attempt; the capture stays armed; "Answer too short — try again". |
| Transcription fails while armed | The capture disarms; the usual overlay error; the dictation stays in History. |
| Armed for 10 minutes with no dictation | The capture disarms; the next dictation is pasted as usual. |
| Score again while that attempt is scoring | Rejected with "This answer is already being scored". |
| The question is deleted while its attempt is scoring | The result is discarded. |
| Invalid IPC arguments (ids, name, kind, language, lengths, 50-question cap) | Rejected with a message; nothing changes. |
| App closed while scoring | On startup the attempt becomes `failed` with "Scoring was interrupted. Try again." |

## Testing

- Vitest:
  - `voice-metrics` with WAVs built in the test: silence only, a steady tone, tone with gaps (pause count and longest pause), leading and trailing silence ignored, two volume levels (variation), too few voiced frames.
  - `practice-capture`: arm, re-arm another question, cancel, claim and deliver, expiry after 10 minutes with an injected clock, claim when not armed.
  - `practice-prompt`: tags, both languages, context present or empty, previous fixes present or absent, tag-like text removed.
  - `practice-validation`: missing criterion, non-integer or out-of-range score, invented or short quote dropped, list limits, `progress` null without a previous attempt.
  - `practice-scores`: last 3 average, fewer than 3, failed attempts ignored, set score, weakest criterion and ties.
  - `groq-practice` with msw at the HTTP boundary: valid answer, timeout, `length`, broken JSON, missing key.
  - `practice-store` against a real in-memory SQLite database (`:memory:`), including deleting a set or question with its children.
  - `practice-service` with a fake model: create an attempt from a capture, short answer, each failure saved as `failed`, score again, one scoring at a time, deleted question mid-scoring, startup recovery.
  - `DictationController`: armed → transcribed with the set's language, not pasted, delivered; not armed → pasted as before.
- Playwright (Electron), with `TRANSCRIPTOR_FAKE_PRACTICE=1` and a fake transcript: create a set and a question, arm it, run a dictation, see the score and the feedback, delete the attempt.
- Not automated: the feedback quality with real answers, and whether the voice metrics match how the answer sounded. These go in the manual checklist.

## Changes made during planning

- The controller claims the capture when **recording starts**, not when processing starts. A long answer that started before the 10-minute limit is not lost.
- If the user cancels (or leaves the screen) while recording, the dictation is pasted as usual. It was transcribed in the set's language.
- Retrying a dictation from History never goes to practice.
- The "Answer too short" notice is part of the capture state and is shown in the view. A too-short answer restarts the 10 minutes. The overlay still shows `done`; the notice appears only in the app.
- A recording shorter than half a second (discarded by the controller) disarms the question.
- Attempts are scored one at a time through a queue. "Score again" is only allowed for a failed attempt.
- The armed state expires silently. The question page reloads the view at `expiresAt`.
- The feedback panel also shows the transcribed answer ("Your answer"), so the user can read what was scored.
- The attempt bars show the last 20 scored attempts.
- E2E runs use `TRANSCRIPTOR_FAKE_RECORDER=1`. It replaces the microphone with a fixed 5 s recording and exposes `globalThis.transcriptorE2E.dictate()` for Playwright's `app.evaluate`.
- The JSON schema leaves out `minimum`/`maximum` for the scores; the validator checks the 0–20 range.
- The database has no foreign keys, so the store deletes a set's or a question's children itself in one transaction.

## Changes made during review

- When saving an answer fails inside `deliver`, the capture disarms and rethrows; the controller shows "Could not save your answer — the text is in your history" and does not paste.
- Every error during scoring, including reading the settings or the store, ends with the attempt marked `failed` and is logged; the change notification is guarded, so a closed window can't leave an attempt stuck in `scoring`.
- A previous attempt with no fixes counts as no previous attempt.
- When the voice can't be measured, the prompt still sends the duration: `not measured (N seconds)`.
- Hiding or minimizing the main window cancels the armed question, so a dictation meant for another app is never taken as an answer.
- A failed question edit keeps the editor open with the typed text.

## Done when

- Sets and questions can be created, edited and deleted.
- A question can be answered by dictation without the text being pasted, and the attempt shows a 0–100 score, the five criteria, strengths, fixes quoted from the real answer, a rewrite and voice metrics.
- Question and set scores, the weakest criterion, the attempt bars and the attempt history update after each attempt.
- A failed attempt keeps its text and can be scored again.
- `npm run lint`, `npm test`, `npx electron-vite build` and `npm run test:e2e` pass.
