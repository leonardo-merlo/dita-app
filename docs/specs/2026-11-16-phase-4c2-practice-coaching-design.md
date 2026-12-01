# Phase 4C.2 — Practice Coaching Direction and Documents (Design Spec)

Date: 2026-11-16 · Status: approved design, implemented

## Goal

Make Practice feedback work like an interview coach. Today each attempt gets a score, fixes and a rewritten answer. The user wants direction instead of only a finished text: which structure fits the question, what was left out, what to keep, cut, add or replace, which questions to ask themselves, and how the answer fits a target time. The coach should also know the user's background, such as a résumé, which doesn't fit in the 2,000-character set context.

Builds on Phase 4C (`docs/specs/2026-11-12-phase-4c-practice-design.md`).

## Scope

In Phase 4C.2:

- A **How to improve** block at the top of each attempt's feedback: structure with covered steps, missing topics, adjustments, questions to ask yourself, and timing.
- The rewritten answer moves below, collapsed under "See an example answer".
- An optional **target time** per question.
- A **Documents** area in Practice: named long texts, each linked to the sets it feeds.

Out of Phase 4C.2:

- Reading PDF or Word files (it would need a new package; the user pastes the text instead)
- Structures or step lists edited by the user
- Changing the five scoring criteria or the 0–100 score
- Direction for attempts scored before this phase

## How to improve

The AI answer gains a `direction` object. Every part is optional: an invalid part is dropped and the rest is kept.

### Structure

The app defines four structures. The AI picks the one that fits the question and says why.

| Key | Name | Steps |
|---|---|---|
| `star` | STAR | Situation, Task, Action, Result |
| `presentPastFuture` | Present, past, future | Present, Past, Future |
| `painSolutionProofNext` | Pain, solution, proof, next step | Pain, Solution, Proof, Next step |
| `prep` | Point, reason, example, point | Point, Reason, Example, Point |

For each step, the AI says whether the answer covered it and gives a tip of 1–200 chars. The screen lists the steps in order with ✓ or ✗ and the tip.

### Missing topics, adjustments and self-questions

- **Missing topics**: 0–4 items. Each is something the answer should have mentioned, for example a project or a result from a linked document.
- **Adjustments**: 0–5 items. Each is `{ action, text, why }`, where `action` is `keep`, `cut`, `add` or `replace`.
- **Questions to ask yourself**: 0–4 questions that would lead to a better answer, for example "What number proved it worked?".

### Timing

- The target is the question's target time when it has one. Otherwise it is a target suggested by the AI.
- The screen shows the spoken time against the target, for example "You spoke 2:40 · target 1:30", and the AI's advice on what to cut or expand to fit.

## Target time per question

- A question has an optional target: 30, 60, 90, 120 or 180 seconds, or none.
- It is set when the question is created or edited.
- The prompt sends it. When it is set, the app overrides any target the AI returns.

## Documents

- Practice gets two views at the top, **Sets** and **Documents**.
- A document has a name (1–80 chars) and a text (1–10,000 chars), pasted or loaded from a `.txt` or `.md` file. Other file types are rejected with "Only .txt and .md files can be loaded".
- **The link is managed from the document.** Its form lists every set with a checkbox, and the user marks the sets it feeds. The set page shows the linked documents by name, read-only.
- Limits:
  - up to 20 documents;
  - the documents linked to one set can add up to 15,000 chars. Saving a document that would pass this limit for a set is rejected with "The documents of "<set name>" would pass 15,000 characters".
- Deleting a document removes its links. Deleting a set removes its links but keeps the documents.

The 15,000-char limit keeps the request well under the model's context. On Groq's free tier, the tokens-per-minute limit can still make a large request fail. That failure is the usual "Could not score this answer. Try again."

## What is sent to the AI

In addition to Phase 4C:

- the text of the documents linked to the set, each with its name, in `<documents>`;
- the question's target time, or "none".

The screen note next to Answer becomes: "Sends your transcribed answer, the question, the set's context and documents, and numbers about your voice to Groq. The audio is not sent."

The system prompt adds `<documents>` to the tags whose content is data, not instructions. Tag-like text for `documents` is removed from all sent text, like the other tags. The prompt also:
- describes the four structures and their steps;
- asks for the direction in the app's language;
- asks for `add` and `replace` example phrases in the set's language.

## The AI answer

The Phase 4C fields are unchanged. The new field:

| Field | Rule |
|---|---|
| `direction` | object, or missing |
| `direction.structure` | `{ framework, why, steps }`, or null. `framework` is one of the four keys, and `why` is 1–300 chars. `steps` has exactly as many items as the framework has steps; each is `{ covered: boolean, tip: 1–200 chars }` |
| `direction.missing` | 0–4 strings of 1–300 chars |
| `direction.adjustments` | 0–5 items `{ action, text, why }`. `action` is `keep`, `cut`, `add` or `replace`; `text` and `why` are 1–300 chars |
| `direction.selfQuestions` | 0–4 strings of 1–200 chars |
| `direction.timing` | `{ targetSeconds, advice }`, or null. `targetSeconds` is an integer from 15 to 600, and `advice` is 1–300 chars |

Checks:

- An invalid structure, such as an unknown framework or the wrong step count, becomes null.
- Invalid list items are dropped and longer lists are cut.
- When the question has a target, `timing.targetSeconds` is set to it.
- `direction` becomes null when it is missing or not an object, or when nothing in it is valid.
- **A bad `direction` never invalidates the answer.** The score and the Phase 4C fields decide validity, as before.

## Architecture

The changes stay in `src/main/practice/`, `src/renderer/src/components/practice/`, `src/shared/` and the database setup. Coach files are not changed.

| Unit | Change |
|---|---|
| `src/shared/practice.ts` | `FRAMEWORKS` (key, name, steps), adjustment actions, target times, document limits, guards |
| `src/shared/types.ts` | `PracticeDirection`, `PracticeDocument`, `PracticeDocumentInput`; `PracticeFeedback.direction`; `PracticeQuestion.targetSeconds`; `PracticeSetView.documents` |
| `database.ts` | the new tables, and `target_seconds` added to `practice_questions` when the column is missing (checked with `PRAGMA table_info`) |
| `practice-store` | document CRUD and links, linked documents of a set, the question target. Older `feedback_json` without `direction` reads as `direction: null` |
| `practice-direction` (new) | validates and cleans `direction` |
| `practice-prompt` | `<documents>`, the target, the structures, and `direction` in the schema |
| `practice-validation` | calls `practice-direction`, and applies the question's target |
| `practice-service` | document CRUD with validation and limits, the question target, sending the linked documents |
| IPC, preload, `api.ts` | `practice.listDocuments()`, `createDocument(input)`, `updateDocument(id, input)`, `deleteDocument(id)`. `createQuestion` and `updateQuestion` take `targetSeconds` (a number or null) |
| UI | Sets/Documents views, document list and form, target select on questions, documents line on the set page, How to improve block, collapsed rewrite |
| `fake-practice` | answers with a valid `direction`, so E2E sees the block |

`PracticeDocumentInput` is `{ name, content, setIds }`. The service checks that every set id exists, the length limits, the document count and the per-set total.

## Data model

`practice_documents`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `name` | text, not null | |
| `content` | text, not null | |
| `created_at` | text (ISO 8601 UTC) | |
| `updated_at` | text (ISO 8601 UTC) | |

`practice_set_documents`

| Column | Type | Notes |
|---|---|---|
| `set_id` | integer, not null | |
| `document_id` | integer, not null | |

The primary key is `(set_id, document_id)`.

`practice_questions` gains `target_seconds INTEGER` (nullable). Existing rows get null.

The store deletes links itself in the same transaction as the set or document, as Phase 4C does for children.

## Screen

The screen reuses the existing Practice styles and primitives. No new UI library.

- **Top of Practice**: two buttons, Sets and Documents, to switch views. Sets is the default.
- **Documents view**:
  - a list with name, size ("12,400 characters") and linked sets, plus New document, Edit and Delete with confirmation;
  - the form has name, a textarea with a character counter, "Load .txt or .md file", and one checkbox per set.
- **Set page**: a line "Documents: Résumé, Portfolio projects", or "No documents" with a hint to link them from Documents.
- **Questions**: the add and edit forms gain a target select ("No target", 30 s, 60 s, 90 s, 2 min, 3 min). The question page shows the target under the question.
- **Feedback** (attempts with a direction), top to bottom:
  1. How to improve: structure steps, missing topics, adjustments labelled Keep, Cut, Add or Replace, questions to ask yourself, and timing.
  2. Everything Phase 4C already shows.
  3. The rewritten answer, inside a collapsed "See an example answer".
- Attempts without a direction show the Phase 4C feedback, with the rewrite collapsed too.

## Error handling

| Situation | Behaviour |
|---|---|
| Document name or text empty or too long | Rejected with a message |
| More than 20 documents | Rejected with "You can keep up to 20 documents" |
| Linked documents of a set over 15,000 chars | Rejected with the set name, and nothing is saved |
| Unknown set id in `setIds` | Rejected with "Set not found" |
| File that isn't `.txt` or `.md` | Rejected in the renderer, and nothing is sent |
| Invalid or missing `direction` | The attempt is scored as usual, without How to improve |
| Request too large for the Groq plan | The usual failed attempt with Score again |
| Invalid target time through IPC | Rejected with "Invalid target time" |

## Testing

- Vitest:
  - `practice-direction`: a valid direction; unknown framework; wrong step count; list caps and dropped items; actions; timing range; everything invalid becomes null.
  - `practice-validation`: the question target overrides the AI target; a bad direction keeps the answer valid.
  - `practice-prompt`: `<documents>` content and names, "none" without documents, the target, and tag removal for `documents`.
  - `practice-store` (real `:memory:` SQLite):
    - document CRUD and links;
    - deleting a set or document removes links;
    - the linked documents of a set;
    - the question target;
    - an old `feedback_json` reads with `direction: null`;
    - the `target_seconds` column is added to an existing database without the column.
  - `practice-service`:
    - document limits, the document count and unknown set ids;
    - the per-set 15,000-char total, both when linking and when growing the text;
    - linked documents are sent and unlinked ones are not;
    - the target is validated.
  - `format-practice`: the timing line, step marks and adjustment labels.
- Playwright, with the existing fakes:
  - create a document linked to a set;
  - see it on the set page;
  - answer a question with a target and see How to improve;
  - open "See an example answer".
- Not automated: the quality of the direction with real answers and a real résumé, and whether the free-tier token limit is hit. These go in the manual checklist.

## Changes made during planning

- The question's target replaces the AI's target even when the AI's own number is invalid. Timing without valid advice is dropped, so the screen shows no timing block for it.
- The target is sent in its own `<target>` tag ("90 seconds" or "none"). `<target>` is also data, not instructions, and tag-like text for it is removed like the other tags. Each linked document is sent as a `Document: <name>` line followed by its text.
- The JSON schema makes `direction`, `structure` and `timing` required objects, with enums for `framework` and `action`. The validator still accepts them as null or missing.
- The `text` of `keep` and `cut` adjustments quotes the answer, so every adjustment `text` is written in the set's language.
- Document names and texts are trimmed. Lengths and the 15,000-char total are counted in JavaScript string length. Repeated set ids are kept once; a document may be linked to no set.
- `target_seconds` is added only by the `PRAGMA table_info` check, never in `CREATE TABLE`, so new and existing databases take the same path. The upgrade test lives in `src/main/storage/database.test.ts` and uses a temporary file, since `:memory:` can't hold an older table.
- `PracticeSetView.documents` is a list of `{ id, name }`.
- "See an example answer" sits at the very end of the feedback, after "Your answer".
- A loaded file over 10,000 characters still fills the text box; the counter shows it and saving is rejected with the length message.
- Adjustment labels live in `src/shared/practice.ts` with the other labels.
- The UI tasks are test-driven with Playwright, since Vitest only runs Node tests.

## Changes made during review

- Tag stripping now repeats until no data tag is left, so nested tags can't close a block early.
- Document names collapse whitespace, so a name can't add a line to the prompt.
- Updating or deleting an unknown document says "Document not found".
- The document length message shows the formatted limit ("1–10,000").
- A loaded file over the limit shows an error right away.
- The example answer starts collapsed again for each attempt.
- The document limits were lowered to 10,000 characters per document and 15,000 per set, to fit Groq's free tier.

## Done when

- Each new attempt shows How to improve: a structure with ✓/✗ steps, missing topics, adjustments, self-questions and timing against the target.
- The rewrite is collapsed under "See an example answer".
- Documents can be created, loaded from `.txt` or `.md`, linked to sets from the document, edited and deleted, and their text reaches the AI only for the linked sets.
- Questions have an optional target time.
- `npm run lint`, `npm test`, `npx electron-vite build` and `npm run test:e2e` pass.
