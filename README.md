# Dita

Local voice dictation for Windows: press a trigger, speak, and get clean text pasted into any app. The interface comes in Portuguese and English, with a dark (default) and a light theme.

## Build your own app from this

1. Copy this repository to your GitHub account and open it in [Claude Code](https://claude.com/claude-code).
2. Write: "Quero criar meu app a partir deste projeto" (or the same in your language).

Claude reads [CLAUDE.md](CLAUDE.md) and guides you step by step: requirements, installation, tests, the new app's identity and the first run. You need Windows 10 or 11 (64-bit), Node.js 22.12 or newer, Git and a free Groq API key.

## Stack

Electron 45 · electron-vite · React 19 · TypeScript 7 · Tailwind 4 · SQLite (built-in `node:sqlite`) · uiohook-napi · groq-sdk (Whisper large-v3-turbo + text cleanup) · whisper.cpp (offline fallback, pinned release b5454, SHA-256 verified) · Vitest · msw · Playwright

## Local setup

```bash
npm install
npm run dev
```

Other scripts:

```bash
npm test          # unit and integration tests (run inside Electron's Node)
npm run test:e2e  # builds the app and runs Playwright against it
npm run lint      # TypeScript typecheck
npm run build
npm run dist      # builds the Windows installer: dist/Dita Setup <version>.exe
npm run update    # builds the installer and installs it silently, then reopens Dita
npm run release   # builds the installer and publishes it to the public releases repository
```

**Personal coaches:** the Mentors screen (PT "Mentores") keeps coaches with their own method (a system prompt) and a chat with each one, by text or by voice through the dictation microphone. It starts with one coach, Vinh Giang; answers come from the Groq coach model, optionally with a Practice set as context. Coaches can also be linked to a Practice set: after an answer is scored, each linked coach adds a short comment to its feedback (one extra Groq call per coach).

Installed copies update themselves from [leonardo-merlo/dita-releases](https://github.com/leonardo-merlo/dita-releases), a public repository that only holds the installers. Dita checks it on startup and every 6 hours; **Settings → Updates** shows the version and an **Update now** button, and the Dictation screen shows a notice when a newer version exists. To publish one, raise `version` in `package.json` and run `npm run release` (needs the GitHub CLI logged in). On a PC with the source code, **Update from the source code** in the same section builds and installs the local code instead.

The installer is not code-signed, so Windows SmartScreen asks for confirmation on first run. The installed app and `npm run dev` share the same data folder (`%APPDATA%\Transcriptor`, kept from the app's former name); quit the installed app from the tray before running `npm run dev`.

## Sharing with other people

- Others install from [leonardo-merlo/dita-releases](https://github.com/leonardo-merlo/dita-releases/releases/latest). The step-by-step guide in Portuguese, with a prompt for Claude Code, is [docs/instalar-dita.md](docs/instalar-dita.md).
- The installer carries no user data. Each install starts empty and keeps its own history, dictionary, snippets, style, mentors, notes and Groq API key in `%APPDATA%\Transcriptor` on that PC.
- On first run Dita creates only the "Polish" transform, the "Vinh Giang" mentor and the default settings.
- Each person needs their own Groq API key (free at console.groq.com); audio and text go to Groq under that key.
- Updates reach every install through the releases repository (see `npm run release`).

## Environment variables

None are needed to run the app. The Groq API key is entered in **Settings** and stored encrypted with Electron `safeStorage` (Windows DPAPI).

Test-only variables, read by the main process (the seed, fake-transcript and Wispr-data ones are ignored in packaged builds):

| Variable | Purpose |
|---|---|
| `TRANSCRIPTOR_USER_DATA` | Use a different data folder (isolates E2E runs) |
| `TRANSCRIPTOR_DISABLE_HOOKS` | `1` skips the global keyboard/mouse hooks |
| `TRANSCRIPTOR_E2E_SEED` | `1` inserts one failed dictation on startup |
| `TRANSCRIPTOR_FAKE_TRANSCRIPT` | Replaces Groq/local transcription with this fixed text |
| `TRANSCRIPTOR_WISPR_DATA` | Read Wispr Flow data from this folder instead of `%APPDATA%\Wispr Flow` |
| `TRANSCRIPTOR_FAKE_RECORDER` | `1` replaces the microphone with a fixed 5 s recording and lets E2E tests start a dictation |
| `TRANSCRIPTOR_FAKE_PRACTICE` | `1` replaces the Groq practice scoring with a fixed answer |
| `TRANSCRIPTOR_FAKE_RELEASE` | Pretends this version is the latest published release, without calling GitHub |
| `TRANSCRIPTOR_FAKE_NOTETAKER` | `1` makes the Notetaker produce fixed segments without recording, and a fixed title and summary |
| `TRANSCRIPTOR_FAKE_COACHES` | `1` replaces the Groq personal-coach chat and answer comments with fixed text |

## Notetaker

The Notetaker is labelled **Transcriber** in the app (PT "Transcritor"); the weekly Coach screen is labelled **Analysis** (PT "Análises").

**Transcriber → Start Transcriber** opens a narrow window on the right edge of the screen and records a meeting or call:

- The microphone (labelled "You") and the computer sound (labelled "Others", captured through Windows loopback) are recorded as two separate streams. If the computer sound cannot be captured, the window says so and only the microphone is recorded.
- About every 5 seconds each stream is cut at a pause and sent to Groq Whisper in the dictation language. Silent chunks are skipped, and a chunk that fails to transcribe is logged to `logs\main.log` without stopping the note.
- Pause and Resume stop and restart the recording; the timer counts only recorded time. Back to Dita hides the side window and returns to the main window while the recording continues; **Open Transcriber** shows it again. Closing the side window with its X stops the note.
- On Stop, the AI (the coach model) names the note. Without an API key, or if the call fails, the note is named after its date and time. Titles can be renamed in the main window.
- The summary and action items are generated only when you click **Generate summary**, during or after the recording.
- Notes are stored in SQLite (`notes` and `note_segments`). Audio is not kept.

Dictation keeps working while the Notetaker records; it uses its own microphone stream.

## Known limitations

- The middle-mouse trigger cannot block the click, so the app under the cursor also receives it.
- Esc cancels a dictation while it records, but the app cannot swallow the key, so the focused app also receives it.
- After pasting, the clipboard is restored only for text and images; other clipboard formats are not restored.
- The Notetaker separates speakers by source only: everyone on the call is "Others". Without headphones, the microphone also picks up the other people from the speakers, so their words can appear twice.
