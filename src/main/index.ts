import { spawn } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { app, BrowserWindow, clipboard, desktopCapturer, globalShortcut, ipcMain, powerMonitor, safeStorage, screen, session, webContents as allWebContents, type Tray, type WebContents } from 'electron'
import Groq from 'groq-sdk'
import { uIOhook, UiohookKey } from 'uiohook-napi'
import { isInsightsPeriod } from '@shared/insights'
import { IPC } from '@shared/ipc-channels'
import { resolveLanguage } from '@shared/language'
import { messageOf } from '@shared/text'
import type { ApiKeyTestResult, AppSettings, OverlayState } from '@shared/types'
import { RecorderBridge } from './audio/recorder-bridge'
import { readDatedTexts } from './coach/coach-rows'
import { CoachService } from './coach/coach-service'
import { CoachStore } from './coach/coach-store'
import { FakeCoach } from './coach/fake-coach'
import { GroqCoach, type CoachModel } from './coach/groq-coach'
import { GroqTextCleaner } from './cleanup/groq-text-cleaner'
import { CoachVoiceInput } from './coaches/coach-voice-input'
import { FakePersonalCoach } from './coaches/fake-personal-coach'
import { GroqPersonalCoach, type PersonalCoachModel } from './coaches/groq-personal-coach'
import { PersonalCoachService } from './coaches/personal-coach-service'
import { PersonalCoachStore } from './coaches/personal-coach-store'
import { listPracticeSetOptions, readPracticeContext } from './coaches/practice-context'
import { VINH_GIANG_COACH } from './coaches/vinh-giang'
import { DictationController, type AudioRecorder } from './dictation/dictation-controller'
import { createErrorLog, describeError } from './diagnostics/error-log'
import { seedFailedDictation } from './e2e-seed'
import createInsightsWorker from './insights/insights-worker?nodeWorker'
import { INSIGHTS_SUPERSEDED_MESSAGE, InsightsService } from './insights/insights-service'
import { registerIpc } from './ipc/register-ipc'
import { registerNotetakerIpc } from './ipc/register-notetaker-ipc'
import type { AudioChunk } from './notes/chunk-pipeline'
import { FakeNoteCapture, FakeNoteModel, FakeNoteTranscriber } from './notes/fake-notetaker'
import { GroqNoteModel } from './notes/groq-note-model'
import { NoteCaptureBridge } from './notes/note-capture-bridge'
import { NoteStore } from './notes/note-store'
import { NotetakerService } from './notes/notetaker-service'
import { DictionaryStore } from './personalization/dictionary-store'
import { SnippetStore } from './personalization/snippet-store'
import { WisprImporter } from './personalization/wispr-import'
import { ClipboardPaster } from './paste/clipboard-paster'
import { systemClipboard } from './paste/system-clipboard'
import { FakeRecorder } from './e2e-recorder'
import { FakePractice } from './practice/fake-practice'
import { GroqPractice, type PracticeModel } from './practice/groq-practice'
import { PracticeCapture } from './practice/practice-capture'
import { PracticeService } from './practice/practice-service'
import { PracticeStore } from './practice/practice-store'
import { AudioFiles } from './storage/audio-files'
import { openDatabase } from './storage/database'
import { HistoryStore } from './storage/history-store'
import { ImportedDictationStore } from './storage/imported-dictation-store'
import { purgeOldAudio } from './storage/retention'
import { safeStorageEncryptor } from './storage/safe-storage-encryptor'
import { SettingsStore } from './storage/settings-store'
import { FallbackTranscriber } from './transcription/fallback-transcriber'
import { GroqTranscriber } from './transcription/groq-transcriber'
import { LocalWhisperInstaller } from './transcription/local-whisper-installer'
import { LocalWhisperTranscriber } from './transcription/local-whisper-transcriber'
import type { Transcriber } from './transcription/transcriber'
import { GroqTextTransformer, type TextTransformer } from './transforms/groq-text-transformer'
import { PressedKeys } from './transforms/pressed-keys'
import { SelectionReader } from './transforms/selection-reader'
import { TransformController } from './transforms/transform-controller'
import { TransformShortcuts, type ShortcutRegistrar } from './transforms/transform-shortcuts'
import { TransformStore } from './transforms/transform-store'
import { tryTransform } from './transforms/try-transform'
import { TAKE_OVER_REQUEST, acquireInstanceLock, isTakeOverRequest } from './single-instance'
import { createTray, setTrayLanguage, type TrayActions } from './tray'
import { toTriggerConfig } from './triggers/hotkey-presets'
import { TriggerInterpreter } from './triggers/trigger-interpreter'
import { startTriggerListener } from './triggers/trigger-listener'
import { isWisprFlowRunning } from './system/wispr-detector'
import { SelfUpdater } from './update/self-updater'
import { downloadInstaller } from './update/download-installer'
import { parseLatestRelease, ReleaseUpdater, RELEASES_REPO, type LatestRelease } from './update/release-updater'
import { createMainWindow } from './windows/main-window'
import { createNotetakerWindow } from './windows/notetaker-window'
import { OverlayPresenter } from './windows/overlay-presenter'
import { createOverlayWindow, showOverlayState } from './windows/overlay-window'
import { createRecorderWindow } from './windows/recorder-window'

// The app was renamed from Transcriptor to Dita. Keeping the old folder keeps the history, settings and API key.
const userDataOverride = process.env['TRANSCRIPTOR_USER_DATA']
app.setPath('userData', userDataOverride ?? join(app.getPath('appData'), 'Transcriptor'))

// Errors go to %APPDATA%\Transcriptor\logs\main.log instead of a blocking dialog, so a failure at startup can be read later.
const errorLog = createErrorLog(join(app.getPath('userData'), 'logs', 'main.log'), () => new Date())
process.on('uncaughtException', (error) => errorLog.write('uncaught exception', error))
process.on('unhandledRejection', (reason) => errorLog.write('unhandled rejection', reason))
app.on('child-process-gone', (_event, details) => errorLog.write('child process gone', `${details.type}: ${details.reason} (${details.exitCode})`))
app.on('web-contents-created', (_event, contents) => {
  contents.on('render-process-gone', (_goneEvent, details) => errorLog.write('renderer gone', `${contents.getURL()}: ${details.reason}`))
  contents.on('console-message', (event) => {
    if (event.level === 'error') errorLog.write('renderer console', `${contents.getURL()}: ${event.message}`)
  })
})

let isQuitting = false
let stopTriggers: (() => void) | null = null
let stopShortcuts: (() => void) | null = null
const KEY_RELEASE_TIMEOUT_MS = 1_000
let recorderWindow: BrowserWindow | null = null
let tray: Tray | null = null
let stopRetentionTimer: (() => void) | null = null
let stopInsights: (() => void) | null = null
const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000
const OVERLAY_RECREATE_LIMIT = 3
const RELEASE_FIRST_CHECK_MS = 10_000
const RELEASE_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000
const OVERLAY_RECREATE_WINDOW_MS = 60_000
const OVERLAY_SETTLE_MS = 2_000

const takeOverInDev = !app.isPackaged
void acquireInstanceLock(takeOverInDev, {
  requestLock: () => (takeOverInDev ? app.requestSingleInstanceLock(TAKE_OVER_REQUEST) : app.requestSingleInstanceLock()),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms))
}).then((locked) => {
  if (locked) void app.whenReady().then(bootstrap).catch((error: unknown) => errorLog.write('startup', error))
  else app.quit()
})

function bootstrap(): void {
  const isRecorder = (webContents: WebContents | null): boolean =>
    webContents !== null &&
    recorderWindow !== null &&
    !recorderWindow.isDestroyed() &&
    webContents === recorderWindow.webContents
  const isAppWindow = (webContents: WebContents | null): boolean =>
    webContents !== null && BrowserWindow.fromWebContents(webContents) !== null
  // Only the hidden recorder window captures audio: the microphone for dictation and the notetaker, and the
  // system sound (display capture with loopback audio) for the notetaker.
  session.defaultSession.setPermissionRequestHandler((webContents, permission, callback) =>
    callback(
      ((permission === 'media' || permission === 'display-capture') && isRecorder(webContents)) ||
        (permission === 'clipboard-sanitized-write' && isAppWindow(webContents))
    )
  )
  session.defaultSession.setPermissionCheckHandler(
    (webContents, permission) =>
      ((permission === 'media' || permission === 'clipboard-sanitized-write') && isAppWindow(webContents)) ||
      (permission === 'display-capture' && isRecorder(webContents))
  )
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    const requester = request.frame ? allWebContents.fromFrame(request.frame) : undefined
    if (!requester || !isRecorder(requester) || !request.audioRequested) {
      callback(null)
      return
    }
    // Chromium needs a video source to hand out loopback audio; the recorder drops the video track right away.
    desktopCapturer
      .getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then((sources) => {
        const source = sources[0]
        callback(source ? { video: source, audio: 'loopback' } : null)
      })
      .catch((error: unknown) => {
        errorLog.write('notetaker', error)
        callback(null)
      })
  })

  const userData = app.getPath('userData')
  const dbPath = join(userData, 'transcriptor.db')
  const db = openDatabase(dbPath)
  const history = new HistoryStore(db)
  const settingsStore = new SettingsStore(db, safeStorageEncryptor, (error) =>
    errorLog.write('api key', `could not decrypt the saved Groq key (encryption available: ${encryptionAvailable()}): ${describeError(error)}`)
  )
  const audioFiles = new AudioFiles(join(userData, 'recordings'))
  const dictionary = new DictionaryStore(db, () => new Date())
  const snippets = new SnippetStore(db, () => new Date())
  const transforms = new TransformStore(db, () => new Date())
  const imported = new ImportedDictationStore(db, () => new Date())
  transforms.seedDefaults()
  const wisprImport = new WisprImporter({ db, dictionary, snippets, transforms, settings: settingsStore, imported, getDataDir: wisprDataDir })
  const insights = new InsightsService({
    createWorker: () => createInsightsWorker({ workerData: { dbPath } }),
    log: (message) => console.error(`[insights] ${message}`)
  })
  stopInsights = () => insights.dispose()
  const installer = new LocalWhisperInstaller(join(userData, 'whisper'))
  const runRetention = (): void => {
    purgeOldAudio(history, audioFiles, settingsStore.get().retentionDays, new Date())
  }
  runRetention()
  const retentionTimer = setInterval(runRetention, RETENTION_INTERVAL_MS)
  stopRetentionTimer = () => clearInterval(retentionTimer)
  if (!app.isPackaged && process.env['TRANSCRIPTOR_E2E_SEED'] === '1') seedFailedDictation(history, audioFiles, new Date())

  const mainWindow = createMainWindow(() => isQuitting)
  // The overlay is a transparent window: if its renderer dies or the GPU process restarts, it can stay invisible
  // for the rest of the session. Recreating it brings the pill back.
  let overlayWindow = createOverlayWindow()
  let overlayRecreations: number[] = []
  let lastOverlayState: OverlayState = { kind: 'hidden' }
  const recreateOverlay = (reason: string): void => {
    const recent = overlayRecreations.filter((time) => Date.now() - time < OVERLAY_RECREATE_WINDOW_MS)
    if (recent.length >= OVERLAY_RECREATE_LIMIT) return
    overlayRecreations = [...recent, Date.now()]
    errorLog.write('overlay', `recreating the pill window: ${reason}`)
    const previous = overlayWindow
    overlayWindow = createOverlayWindow()
    watchOverlay(overlayWindow)
    if (!previous.isDestroyed()) previous.destroy()
  }
  const watchOverlay = (window: BrowserWindow): void => {
    window.webContents.on('render-process-gone', (_event, details) => recreateOverlay(`renderer ${details.reason}`))
    window.webContents.on('did-fail-load', (_event, code, description) => recreateOverlay(`load failed ${code} ${description}`))
    // A pill recreated mid-recording would stay blank until the next state change.
    window.webContents.once('did-finish-load', () => {
      if (!window.isDestroyed() && lastOverlayState.kind !== 'hidden') showOverlayState(window, lastOverlayState)
    })
  }
  watchOverlay(overlayWindow)
  app.on('child-process-gone', (_event, details) => {
    if (details.type === 'GPU') recreateOverlay('GPU process restarted')
  })
  // After sleep, a screen lock or a display change, Windows can stop painting the transparent pill without any
  // crash event, so it stays invisible while dictation keeps working. These events arrive in bursts while the
  // system settles, so one recreation runs after the last of them.
  let pendingOverlayRefresh: NodeJS.Timeout | null = null
  const refreshOverlayAfter = (reason: string): void => {
    if (pendingOverlayRefresh) clearTimeout(pendingOverlayRefresh)
    pendingOverlayRefresh = setTimeout(() => {
      pendingOverlayRefresh = null
      recreateOverlay(reason)
    }, OVERLAY_SETTLE_MS)
  }
  powerMonitor.on('resume', () => refreshOverlayAfter('system resumed'))
  powerMonitor.on('unlock-screen', () => refreshOverlayAfter('screen unlocked'))
  powerMonitor.on('on-ac', () => refreshOverlayAfter('power source changed'))
  powerMonitor.on('on-battery', () => refreshOverlayAfter('power source changed'))
  screen.on('display-added', () => refreshOverlayAfter('display added'))
  screen.on('display-removed', () => refreshOverlayAfter('display removed'))
  screen.on('display-metrics-changed', () => refreshOverlayAfter('display changed'))
  const currentOverlay = (): BrowserWindow => {
    if (overlayWindow.isDestroyed()) recreateOverlay('window destroyed')
    return overlayWindow
  }
  ipcMain.handle(IPC.systemWisprRunning, () => isWisprFlowRunning())

  const updater = new SelfUpdater({
    getSourceDir: () => settingsStore.get().updateSourceDir || defaultSourceDir(),
    exists: existsSync,
    listDir: (path) => readdirSync(path).map((name) => ({ name, modifiedMs: statSync(join(path, name)).mtimeMs })),
    join,
    runBuild: (sourceDir) => {
      // npm is a .cmd script on Windows, which Node only starts through a shell.
      const child = spawn('npm run dist', { cwd: sourceDir, shell: true, windowsHide: true })
      return {
        onOutput: (callback) => {
          child.stdout?.on('data', (chunk: Buffer) => callback(chunk.toString()))
          child.stderr?.on('data', (chunk: Buffer) => callback(chunk.toString()))
        },
        onExit: (callback) => {
          child.on('error', (error) => {
            errorLog.write('update', error)
            callback(null)
          })
          child.on('close', (code) => callback(code))
        }
      }
    },
    // /S installs silently into the current folder; --force-run opens Dita again when it finishes.
    launchInstaller: (installer) => spawn(installer, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref(),
    quit: () => {
      isQuitting = true
      app.quit()
    },
    onChanged: () => {
      if (!mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.updateChanged)
    }
  })
  ipcMain.handle(IPC.updateStatus, () => updater.status())
  ipcMain.handle(IPC.updateStart, () => updater.start())

  const fakeRelease = app.isPackaged ? undefined : process.env['TRANSCRIPTOR_FAKE_RELEASE']
  const releases = new ReleaseUpdater({
    currentVersion: app.getVersion(),
    fetchLatest: fakeRelease ? async () => ({ version: fakeRelease, installerUrl: '' }) : fetchLatestRelease,
    download: (url) => downloadInstaller(url, app.getPath('temp')),
    // /S installs silently into the current folder; --force-run opens Dita again when it finishes.
    launchInstaller: (installer) => spawn(installer, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref(),
    quit: () => {
      isQuitting = true
      app.quit()
    },
    onChanged: () => {
      if (!mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.releaseChanged)
    }
  })
  ipcMain.handle(IPC.releaseStatus, () => releases.status())
  ipcMain.handle(IPC.releaseCheck, () => releases.check())
  ipcMain.handle(IPC.releaseInstall, () => releases.install())
  if (app.isPackaged || fakeRelease) {
    const checkReleases = (): void => {
      releases.check().catch((error: unknown) => errorLog.write('release check', error))
    }
    setTimeout(checkReleases, RELEASE_FIRST_CHECK_MS)
    setInterval(checkReleases, RELEASE_CHECK_INTERVAL_MS)
  }
  const spawnRecorder = (): void => {
    const created = createRecorderWindow()
    recorderWindow = created
    created.webContents.on('render-process-gone', () => {
      if (recorderWindow !== created) return
      spawnRecorder()
      if (!created.isDestroyed()) created.destroy()
    })
  }
  spawnRecorder()

  const getApiKey = (): string | null => settingsStore.getApiKey()
  const transcriber = createTranscriber(getApiKey, installer)

  let notetakerWindow: BrowserWindow | null = null
  const sendToNoteWindows = (channel: string, ...args: unknown[]): void => {
    for (const window of [mainWindow, notetakerWindow]) if (window && !window.isDestroyed()) window.webContents.send(channel, ...args)
  }
  const fakeNotetaker = !app.isPackaged && process.env['TRANSCRIPTOR_FAKE_NOTETAKER'] === '1'
  const logNotetaker = (error: unknown): void => errorLog.write('notetaker', error)
  const acceptNoteChunk = (chunk: AudioChunk): void => notetaker.acceptChunk(chunk)
  const notetaker = new NotetakerService({
    store: new NoteStore(db),
    capture: fakeNotetaker
      ? new FakeNoteCapture(acceptNoteChunk)
      : new NoteCaptureBridge(() => recorderWindow, () => settingsStore.get().microphoneId, acceptNoteChunk, logNotetaker),
    transcriber: fakeNotetaker ? new FakeNoteTranscriber() : transcriber,
    model: fakeNotetaker ? new FakeNoteModel() : new GroqNoteModel({ getApiKey, getModel: () => settingsStore.get().coachModel }),
    getSettings: () => settingsStore.get(),
    getInterfaceLanguage: () => resolveLanguage(settingsStore.get().interfaceLanguage, app.getLocale()),
    hasApiKey: () => fakeNotetaker || getApiKey() !== null,
    now: () => new Date(),
    onState: (state) => sendToNoteWindows(IPC.notetakerStateChanged, state),
    onSegment: (segment) => sendToNoteWindows(IPC.notetakerSegment, segment),
    onNotesChanged: () => sendToNoteWindows(IPC.notesChanged),
    log: logNotetaker
  })
  notetaker.recoverInterrupted()
  const openNotetakerWindow = (): void => {
    if (notetakerWindow && !notetakerWindow.isDestroyed()) {
      notetakerWindow.show()
      notetakerWindow.focus()
      return
    }
    const created = createNotetakerWindow(screen.getDisplayMatching(mainWindow.getBounds()).workArea)
    notetakerWindow = created
    // Closing the side window ends the note; going back only hides it and keeps it recording.
    created.on('closed', () => {
      if (notetakerWindow === created) notetakerWindow = null
      void notetaker.stop()
    })
  }
  const fakeRecorder = !app.isPackaged && process.env['TRANSCRIPTOR_FAKE_RECORDER'] === '1'
  const recorder: AudioRecorder = fakeRecorder
    ? new FakeRecorder()
    : new RecorderBridge(
        () => recorderWindow,
        (level) => currentOverlay().webContents.send(IPC.overlayLevel, level)
      )

  let triggerConfigJson = JSON.stringify(toTriggerConfig(settingsStore.get()))
  const interpreter = new TriggerInterpreter(toTriggerConfig(settingsStore.get()), (event) => {
    if (event === 'start') void controller.start()
    else if (event === 'stop') void controller.stop()
    else void controller.cancel()
  })

  const setTimer = (callback: () => void, ms: number): (() => void) => {
    const timer = setTimeout(callback, ms)
    return () => clearTimeout(timer)
  }
  const overlay = new OverlayPresenter((state) => {
    lastOverlayState = state
    showOverlayState(currentOverlay(), state)
  }, setTimer)

  const sendPracticeChanged = (): void => {
    if (!mainWindow.isDestroyed()) mainWindow.webContents.send(IPC.practiceChanged)
  }
  const capture = new PracticeCapture({
    now: () => new Date(),
    onChanged: sendPracticeChanged,
    onAnswer: (questionId, answer) => practice.acceptAnswer(questionId, answer)
  })
  const paster = new ClipboardPaster()
  const coachVoice = new CoachVoiceInput({
    recorder,
    transcriber,
    isDictating: () => controller.currentPhase !== 'idle',
    getSettings: () => settingsStore.get()
  })
  const controller = new DictationController({
    recorder,
    transcriber,
    cleaner: new GroqTextCleaner({ getApiKey, getModel: () => settingsStore.get().cleanupModel }),
    paster,
    history,
    audioFiles,
    getSettings: () => settingsStore.get(),
    getPersonalization: () => ({ entries: dictionary.list(), snippets: snippets.list() }),
    isBusyElsewhere: () => transformController.busy || coachVoice.busy,
    overlay,
    onHistoryChanged: () => mainWindow.webContents.send(IPC.historyChanged),
    onSessionEnded: () => interpreter.reset(),
    now: () => new Date(),
    setTimer,
    capture
  })

  const pressedKeys = new PressedKeys()
  const hooksEnabled = process.env['TRANSCRIPTOR_DISABLE_HOOKS'] !== '1'
  const transformer = createTransformer(getApiKey, () => settingsStore.get().transformModel)
  const coach = new CoachService({
    store: new CoachStore(db),
    readRows: (fromIso, toIso) => readDatedTexts(db, fromIso, toIso),
    model: createCoachModel(getApiKey, () => settingsStore.get().coachModel),
    getSettings: () => settingsStore.get(),
    hasApiKey: () => getApiKey() !== null,
    now: () => new Date()
  })
  const practiceStore = new PracticeStore(db)
  const practice = new PracticeService({
    store: practiceStore,
    capture,
    model: createPracticeModel(getApiKey, () => settingsStore.get().coachModel),
    commentOnAnswer: (coachId, input) => personalCoaches.commentOnAnswer(coachId, input),
    getSettings: () => settingsStore.get(),
    hasApiKey: () => getApiKey() !== null,
    now: () => new Date(),
    onChanged: sendPracticeChanged,
    log: (error) => console.error('[practice]', error)
  })
  practice.recoverInterrupted()
  const personalCoachStore = new PersonalCoachStore(db)
  personalCoachStore.seedOnce(VINH_GIANG_COACH, new Date().toISOString())
  const personalCoaches = new PersonalCoachService({
    store: personalCoachStore,
    model: createPersonalCoachModel(getApiKey, () => settingsStore.get().coachModel),
    hasApiKey: () => getApiKey() !== null,
    listPracticeSets: () => listPracticeSetOptions(practiceStore),
    readPracticeContext: (setId) => readPracticeContext(practiceStore, setId),
    now: () => new Date()
  })
  mainWindow.on('hide', () => practice.cancel())
  mainWindow.on('minimize', () => practice.cancel())
  mainWindow.on('hide', () => void coachVoice.cancel())
  mainWindow.on('minimize', () => void coachVoice.cancel())
  if (fakeRecorder) {
    Object.assign(globalThis, {
      transcriptorE2E: {
        dictate: async (): Promise<void> => {
          await controller.start()
          await controller.stop()
        },
        cancel: async (): Promise<void> => {
          await controller.start()
          await controller.cancel()
        }
      }
    })
  }
  const transformController = new TransformController({
    findByShortcut: (shortcut) => transforms.findByShortcut(shortcut),
    selection: new SelectionReader({
      clipboard: systemClipboard,
      waitForKeysReleased: () => pressedKeys.waitForRelease(KEY_RELEASE_TIMEOUT_MS),
      tapCopy: () => uIOhook.keyTap(UiohookKey.C, [UiohookKey.Ctrl]),
      sleep: delay
    }),
    transformer,
    paster,
    writeClipboard: (text) => clipboard.writeText(text),
    isBusyElsewhere: () => controller.currentPhase !== 'idle',
    overlay
  })
  const registrar: ShortcutRegistrar = hooksEnabled
    ? {
        register: (accelerator, callback) => globalShortcut.register(accelerator, callback),
        unregister: (accelerator) => globalShortcut.unregister(accelerator)
      }
    : { register: () => true, unregister: () => undefined }
  const transformShortcuts = new TransformShortcuts(registrar, (shortcut) => void transformController.runShortcut(shortcut))
  const syncTransformShortcuts = (): void =>
    transformShortcuts.sync(transforms.list().flatMap((transform) => (transform.shortcut === null ? [] : [transform.shortcut])))
  syncTransformShortcuts()
  stopShortcuts = () => transformShortcuts.stop()

  const openMainWindow = (): void => {
    mainWindow.show()
    mainWindow.focus()
  }

  const trayActions: TrayActions = {
    open: openMainWindow,
    quit: () => {
      isQuitting = true
      app.quit()
    }
  }

  registerIpc({
    history,
    audioFiles,
    controller,
    settingsStore,
    installer,
    dictionary,
    snippets,
    wisprImport,
    transforms,
    syncTransformShortcuts,
    refusedShortcuts: () => transformShortcuts.refused(),
    tryTransform: (prompt, text) => tryTransform(transformer, prompt, text),
    onSettingsChanged: (settings: AppSettings) => {
      const triggerConfig = toTriggerConfig(settings)
      const serialized = JSON.stringify(triggerConfig)
      if (serialized !== triggerConfigJson) {
        triggerConfigJson = serialized
        void controller.stop()
        interpreter.setConfig(triggerConfig)
      }
      app.setLoginItemSettings({ openAtLogin: settings.launchOnStartup })
      if (tray) setTrayLanguage(tray, trayActions, resolveLanguage(settings.interfaceLanguage, app.getLocale()))
    },
    onHistoryChanged: () => mainWindow.webContents.send(IPC.historyChanged),
    onCoachChanged: () => mainWindow.webContents.send(IPC.coachChanged),
    coach,
    practice,
    personalCoaches,
    coachVoice,
    getInsights: async (period) => {
      if (!isInsightsPeriod(period)) throw new Error('Invalid period')
      const { fillerWords, typingWpm } = settingsStore.get()
      try {
        return {
          insights: await insights.get({ period, now: new Date().toISOString(), fillerWords, typingWpm }),
          wisprAvailable: existsSync(join(wisprDataDir(), 'flow.sqlite'))
        }
      } catch (error) {
        if (messageOf(error) === INSIGHTS_SUPERSEDED_MESSAGE) return null
        throw error
      }
    },
    testApiKey: () => testApiKey(getApiKey()),
    openSettings: () => {
      openMainWindow()
      mainWindow.webContents.send(IPC.navigateSettings)
    }
  })

  registerNotetakerIpc({
    notetaker,
    start: () => {
      openNotetakerWindow()
      return notetaker.start()
    },
    back: () => {
      if (notetakerWindow && !notetakerWindow.isDestroyed()) notetakerWindow.hide()
      openMainWindow()
      mainWindow.webContents.send(IPC.navigateNotetaker)
    },
    log: logNotetaker
  })

  if (hooksEnabled) stopTriggers = startTriggerListener(interpreter, pressedKeys)

  tray = createTray(trayActions, resolveLanguage(settingsStore.get().interfaceLanguage, app.getLocale()))

  app.on('second-instance', (_event, _argv, _workingDirectory, additionalData) => {
    if (!app.isPackaged && isTakeOverRequest(additionalData)) {
      isQuitting = true
      app.quit()
      return
    }
    openMainWindow()
  })
}

function createTranscriber(getApiKey: () => string | null, installer: LocalWhisperInstaller): Transcriber {
  const fakeTranscript = app.isPackaged ? undefined : process.env['TRANSCRIPTOR_FAKE_TRANSCRIPT']
  if (fakeTranscript) return { transcribe: async () => ({ text: fakeTranscript, engine: 'groq' }) }
  return new FallbackTranscriber(
    new GroqTranscriber({ getApiKey }),
    new LocalWhisperTranscriber({ getPaths: () => installer.paths(), tempDir: app.getPath('temp') })
  )
}

function createTransformer(getApiKey: () => string | null, getModel: () => string): TextTransformer {
  const fakeAnswer = app.isPackaged ? undefined : process.env['TRANSCRIPTOR_FAKE_TRANSFORM']
  if (fakeAnswer) return { transform: async () => fakeAnswer }
  return new GroqTextTransformer({ getApiKey, getModel })
}

function createCoachModel(getApiKey: () => string | null, getModel: () => string): CoachModel {
  if (!app.isPackaged && process.env['TRANSCRIPTOR_FAKE_COACH'] === '1') return new FakeCoach()
  return new GroqCoach({ getApiKey, getModel })
}

function createPracticeModel(getApiKey: () => string | null, getModel: () => string): PracticeModel {
  if (!app.isPackaged && process.env['TRANSCRIPTOR_FAKE_PRACTICE'] === '1') return new FakePractice()
  return new GroqPractice({ getApiKey, getModel })
}

function createPersonalCoachModel(getApiKey: () => string | null, getModel: () => string): PersonalCoachModel {
  if (!app.isPackaged && process.env['TRANSCRIPTOR_FAKE_COACHES'] === '1') return new FakePersonalCoach()
  return new GroqPersonalCoach({ getApiKey, getModel })
}

async function fetchLatestRelease(): Promise<LatestRelease | null> {
  const response = await fetch(`https://api.github.com/repos/${RELEASES_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Dita-updater' },
    signal: AbortSignal.timeout(15_000)
  })
  if (response.status === 404) return null
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`)
  return parseLatestRelease(await response.json())
}

function encryptionAvailable(): string {
  try {
    return String(safeStorage.isEncryptionAvailable())
  } catch (error) {
    return `unknown (${error instanceof Error ? error.message : String(error)})`
  }
}

function defaultSourceDir(): string {
  return app.isPackaged ? join(app.getPath('home'), 'Projects', 'own', 'transcriptor') : app.getAppPath()
}

function wisprDataDir(): string {
  const override = app.isPackaged ? undefined : process.env['TRANSCRIPTOR_WISPR_DATA']
  return override || join(app.getPath('appData'), 'Wispr Flow')
}

async function testApiKey(apiKey: string | null): Promise<ApiKeyTestResult> {
  if (!apiKey) return { ok: false, error: 'No API key saved' }
  try {
    await new Groq({ apiKey, maxRetries: 0, timeout: 10_000 }).models.list()
    return { ok: true, error: null }
  } catch (error) {
    return { ok: false, error: messageOf(error) }
  }
}

app.on('before-quit', () => {
  isQuitting = true
  stopTriggers?.()
  stopShortcuts?.()
  stopRetentionTimer?.()
  stopInsights?.()
})

app.on('will-quit', () => globalShortcut.unregisterAll())

app.on('window-all-closed', () => {
  // Keep running in the tray; quitting happens from the tray menu.
})
