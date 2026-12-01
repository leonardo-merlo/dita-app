# Dita

Local voice dictation for Windows: press a trigger, speak, and clean text is pasted into any app. This repository is a starting point for people who want to build their own app from it. Stack, scripts and test variables are in [README.md](README.md).

## First session in a new copy

The copy is new while `electron-builder.yml` still has `appId: dev.leonardomerlo.transcriptor`. In that case, whatever the first message is, guide the user through the steps below before changing features.

- Answer in the user's language (the original author writes in Portuguese). Assume a beginner: one step at a time, plain words, and explain each technical term the first time.
- Say what a command does before running it, and ask before installing anything on the computer or publishing anything.

### 1. Ask what they want

Ask whether they want to use Dita as it is or build their own app from it. To only use it, follow [docs/instalar-dita.md](docs/instalar-dita.md) and stop here. To build their own, ask for the app name and what should be different.

### 2. Check the computer

- Windows 10 or 11, 64-bit. The app uses Windows-only features (global triggers, paste, system audio capture, NSIS installer). On macOS or Linux, say that a port is needed before going on.
- Node.js 22.12 or newer (`node --version`) and Git.
- A GitHub repository of their own. If `origin` points to a repository they do not own, help them create theirs and point `origin` to it.

### 3. Check that the copy works

```powershell
npm install
npm run lint
npm test
npm run build
```

Fix any failure before going on.

### 4. Give the app its own identity

Do this **before** the first `npm run dev`. With the original values, the new app shares the data folder, history, API key and single-instance lock with an installed Dita, and its updater offers the original author's releases.

| What | Where |
|---|---|
| App id | `appId` in `electron-builder.yml` |
| App name and shortcut name | `productName` and `shortcutName` in `electron-builder.yml` |
| Package name, author, description, version | `package.json` (then `npm install`, which updates `package-lock.json`) |
| Data folder (`%APPDATA%\Transcriptor`) | `app.setPath('userData', ...)` in `src/main/index.ts`, including the comment above it |
| Update repository | `RELEASES_REPO` in `src/main/update/release-updater.ts` **and** in `scripts/release.mjs` |
| Installer file name (`Dita Setup <version>.exe`) | `INSTALLER_PATTERN` and the error message in `src/main/update/self-updater.ts`, `src/main/update/download-installer.ts`, `scripts/update.mjs`, `scripts/release.mjs` |
| Default source folder for "Update from the source code" | `defaultSourceDir()` in `src/main/index.ts` |
| User-Agent of the update check | `Dita-updater` in `src/main/index.ts` |
| Visible name | `git grep -w Dita -- src e2e` (translations, window titles, tray, tests) |
| Icons | `resources/`, `build/icon.png`, `scripts/generate-icons.cjs` (`npm run icons`) |
| README and install guide | `README.md`, `docs/instalar-dita.md` (both link to the original releases) |

`RELEASES_REPO` should name a public repository of the user that only holds installers. It can be created later: while it does not exist, the app reports that it is up to date.

Finish with `git grep -niE "leonardo|dita-releases"` to find leftovers, then run lint, tests and build again.

### 5. Run it

1. `npm run dev`
2. The user creates a free API key at console.groq.com and types it in **Settings** inside the app. Never ask for the key in the chat and never write it to a file. Audio and text are sent to Groq under that key.
3. Test one dictation in Notepad.

### 6. Make it theirs

Plan each change with the user before coding. `docs/specs/`, `docs/plans/` and `docs/backlog.md` are the original author's history: useful to understand decisions, not a task list for the new app. The built-in mentor in `src/main/coaches/vinh-giang.ts` uses a real person's name; suggest replacing it with their own coach before they distribute the app.

## Working in the code

- `src/main` (Electron main process), `src/preload` (bridge exposed to the interface), `src/renderer` (React interface), `src/shared` (types and IPC channel names), `e2e` (Playwright).
- TypeScript strict. Tests sit next to the file they test.
- Run `npm test` through npm: the tests run inside Electron's Node.
- Ask before adding a dependency.
