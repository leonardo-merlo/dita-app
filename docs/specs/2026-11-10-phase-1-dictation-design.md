# Phase 1 — Dictation + History (Design Spec)

Date: 2026-11-10 · Status: approved design, pending spec review

## Goal

A local Windows desktop app that replaces the daily dictation workflow of a commercial voice-dictation tool: press a trigger, speak, and get clean text pasted into whatever app has focus. Every dictation is kept in a local history so nothing is lost when transcription fails. Target cost: under US$1/month for ~800 minutes of audio.

Working name: **Transcriptor**. Own name and visual identity; no third-party branding.

## Scope

In Phase 1:

- Global triggers: mouse middle button (toggle), hold-to-talk key, toggle hotkey
- Floating status overlay (recording / processing / done / error)
- Microphone recording
- Transcription via Groq, local whisper.cpp fallback
- AI cleanup of the transcript via a Groq text model
- Paste into the focused app, then restore the previous clipboard
- History screen: list, copy, replay audio, retry failed transcriptions
- Settings: API key, trigger bindings, cleanup on/off, audio retention days, microphone selection
- App shell with the sidebar navigation for future screens (only Dictation and Settings enabled)

Out of Phase 1 (later phases, in this order):

1. Dictionary, Snippets, Style (plus import from the existing tool if its local data is readable)
2. Transforms
3. Insights
4. Notetaker (system audio capture + summaries)

## Stack

- Electron + electron-vite
- React 19, TypeScript (strict), Tailwind 4, hand-written shadcn-style UI primitives (no Radix in Phase 1)
- `uiohook-napi` — global keyboard/mouse hooks and synthetic Ctrl+V
- Built-in `node:sqlite` (Node 24 inside Electron) — local database; replaces `better-sqlite3`, which has no prebuilt binary for Electron 45
- `groq-sdk` — transcription and cleanup API
- whisper.cpp CLI binary (`whisper-cli.exe`) + `ggml-small` model, downloaded from the official `ggerganov/whisper.cpp` releases on first use of the fallback
- Vitest (unit), Playwright for Electron (E2E)

UI language: English. Repository, code and docs: English (public portfolio project).

## Architecture

Three Electron windows, one main process.

| Unit | Process | Responsibility |
|---|---|---|
| `trigger-listener` | main | Wraps `uiohook-napi`. Emits `start` / `stop` from the three trigger modes. Knows nothing about audio. |
| `dictation-controller` | main | State machine: `idle → recording → transcribing → cleaning → pasting → idle`, plus `error`. Orchestrates the units below. Only unit that holds session state. |
| `recorder` | hidden renderer window | `getUserMedia` + `AudioContext` at 16 kHz mono, encoded as WAV. The same file is sent to Groq and to the local fallback (no transcoding). Streams level data for the overlay waveform. On stop, returns the WAV to main via IPC. |
| `transcriber` | main | Interface `transcribe(audio, language): Promise<string>`. Two implementations: `GroqTranscriber` (`whisper-large-v3-turbo`) and `LocalWhisperTranscriber` (spawns `whisper-cli.exe`). Falls back to local on network error or timeout (10 s). |
| `text-cleaner` | main | Interface `clean(raw): Promise<string>`. Groq text model with a fixed cleanup prompt (remove filler words, fix punctuation, keep meaning and language). Model id is a setting. On failure, returns the raw text unchanged. |
| `paster` | main | Saves the current clipboard, writes the text, sends Ctrl+V via `uiohook-napi`, restores the clipboard after 300 ms. |
| `history-store` | main | SQLite repository for dictations. Saves audio files under `userData/recordings/`. Deletes audio older than the retention setting on app start. |
| `settings-store` | main | Settings in SQLite; Groq API key encrypted with Electron `safeStorage` (Windows DPAPI). |
| `overlay` | overlay window | Frameless, transparent, always-on-top, non-focusable pill near the bottom center of the screen. Renders state + live waveform. |
| `app-ui` | main window | Sidebar shell, Dictation (history) screen, Settings screen. Talks to main only through a typed preload API. |

Renderer windows have `contextIsolation: true`, `nodeIntegration: false`; all access goes through `contextBridge` with typed channels.

## Data flow

1. `trigger-listener` emits `start` → controller tells `recorder` to start, shows overlay in `recording`.
2. `trigger-listener` emits `stop` → `recorder` returns audio → controller saves a history row with status `recorded` and the audio file.
3. `transcriber` → raw text saved, status `transcribed`.
4. `text-cleaner` (if enabled) → clean text saved, status `done`.
5. `paster` pastes the final text. Overlay shows `done` for 1 s, then hides.

Recordings shorter than 0.5 s are discarded (accidental clicks). Maximum recording length: 10 minutes; the recorder stops automatically.

## Data model

`dictations`

| Column | Type | Notes |
|---|---|---|
| `id` | integer PK | |
| `created_at` | text (ISO 8601) | |
| `duration_ms` | integer | |
| `audio_path` | text, nullable | null after retention cleanup |
| `raw_text` | text, nullable | |
| `final_text` | text, nullable | |
| `engine` | text | `groq` or `local` |
| `status` | text | `recorded`, `transcribed`, `done`, `failed` |
| `error` | text, nullable | |
| `word_count` | integer | computed from `final_text`; feeds Insights later |

`settings` — key/value table (`key` text PK, `value` text JSON).

## Error handling

- Groq network error / timeout → local fallback; `engine = local`.
- Both engines fail → status `failed`, overlay shows error, history row shows **Retry** (re-runs from the saved audio).
- Cleanup fails → paste the raw text; no error shown.
- Missing API key → overlay error with "Open settings"; audio is still saved so it can be retried.
- Microphone unavailable → overlay error; no history row.
- Paste target lost focus → the clipboard is still restored; the text stays in history with a copy button.
- Trigger keys are not swallowed: the hold/toggle keys also reach the focused app, so presets avoid keys with side effects where possible.

## History screen

Grouped by day (Today, Yesterday, dates). Each row: time, final text (or "Retry your 0:14 transcription" when failed), actions: play audio, copy, retry, delete. Search box filters by text.

## Settings

- Groq API key (masked input, test button)
- Triggers: middle mouse toggle on/off; hold-to-talk key; toggle hotkey
- AI cleanup on/off; cleanup model id
- Transcription language (default `pt`)
- Microphone device
- Audio retention days (default 7)
- Launch on Windows startup

## Testing

- Vitest: `dictation-controller` state transitions (with fake transcriber/cleaner/paster), fallback logic, retention cleanup, `history-store` against a real temporary SQLite file.
- Groq calls mocked at the HTTP boundary (`msw`), not by mocking the SDK.
- Playwright (Electron): app launches, history screen renders saved rows, retry button re-runs a failed row with a fake transcriber.
- Manual check: trigger → speak → text pasted in Notepad and VS Code.

## Done when

- All three triggers start and stop a dictation from any app.
- Spoken Portuguese is pasted as cleaned text in under ~2 s for a 15 s clip with internet.
- With Wi-Fi off, the local fallback produces text.
- Every dictation appears in history; failed ones can be retried.
- API key is never stored in plain text.
