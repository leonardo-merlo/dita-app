import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import type { TranscriptorApi, Unsubscribe } from '@shared/api'
import { IPC } from '@shared/ipc-channels'

function subscribe<Args extends unknown[]>(channel: string, callback: (...args: Args) => void): Unsubscribe {
  const listener = (_event: IpcRendererEvent, ...args: unknown[]): void => callback(...(args as Args))
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: TranscriptorApi = {
  history: {
    list: (query) => ipcRenderer.invoke(IPC.historyList, query),
    retry: (id) => ipcRenderer.invoke(IPC.historyRetry, id),
    remove: (id) => ipcRenderer.invoke(IPC.historyRemove, id),
    audio: (id) => ipcRenderer.invoke(IPC.historyAudio, id),
    onChanged: (callback) => subscribe(IPC.historyChanged, callback)
  },
  settings: {
    get: () => ipcRenderer.invoke(IPC.settingsGet),
    update: (patch) => ipcRenderer.invoke(IPC.settingsUpdate, patch),
    setApiKey: (key) => ipcRenderer.invoke(IPC.settingsSetApiKey, key),
    testApiKey: () => ipcRenderer.invoke(IPC.settingsTestApiKey)
  },
  localWhisper: {
    status: () => ipcRenderer.invoke(IPC.localWhisperStatus),
    install: () => ipcRenderer.invoke(IPC.localWhisperInstall)
  },
  dictionary: {
    list: () => ipcRenderer.invoke(IPC.dictionaryList),
    create: (input) => ipcRenderer.invoke(IPC.dictionaryCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.dictionaryUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.dictionaryRemove, id)
  },
  snippets: {
    list: () => ipcRenderer.invoke(IPC.snippetsList),
    create: (input) => ipcRenderer.invoke(IPC.snippetsCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.snippetsUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.snippetsRemove, id)
  },
  wisprImport: {
    preview: () => ipcRenderer.invoke(IPC.wisprImportPreview),
    apply: (selection) => ipcRenderer.invoke(IPC.wisprImportApply, selection)
  },
  transforms: {
    list: () => ipcRenderer.invoke(IPC.transformsList),
    create: (input) => ipcRenderer.invoke(IPC.transformsCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.transformsUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.transformsRemove, id),
    try: (prompt, text) => ipcRenderer.invoke(IPC.transformsTry, prompt, text)
  },
  insights: {
    get: (period) => ipcRenderer.invoke(IPC.insightsGet, period)
  },
  coach: {
    view: () => ipcRenderer.invoke(IPC.coachView),
    review: () => ipcRenderer.invoke(IPC.coachReview),
    getReview: (id) => ipcRenderer.invoke(IPC.coachGetReview, id),
    deleteReview: (id) => ipcRenderer.invoke(IPC.coachDeleteReview, id),
    startFocus: (reviewId, optionIndex, targetPercent) => ipcRenderer.invoke(IPC.coachStartFocus, reviewId, optionIndex, targetPercent),
    updateFocusTarget: (targetPercent) => ipcRenderer.invoke(IPC.coachUpdateFocusTarget, targetPercent),
    onChanged: (callback) => subscribe(IPC.coachChanged, callback)
  },
  practice: {
    view: () => ipcRenderer.invoke(IPC.practiceView),
    getSet: (id) => ipcRenderer.invoke(IPC.practiceGetSet, id),
    getQuestion: (id) => ipcRenderer.invoke(IPC.practiceGetQuestion, id),
    getAttempt: (id) => ipcRenderer.invoke(IPC.practiceGetAttempt, id),
    createSet: (input) => ipcRenderer.invoke(IPC.practiceCreateSet, input),
    updateSet: (id, input) => ipcRenderer.invoke(IPC.practiceUpdateSet, id, input),
    deleteSet: (id) => ipcRenderer.invoke(IPC.practiceDeleteSet, id),
    createQuestion: (setId, text, targetSeconds) => ipcRenderer.invoke(IPC.practiceCreateQuestion, setId, text, targetSeconds),
    updateQuestion: (id, text, targetSeconds) => ipcRenderer.invoke(IPC.practiceUpdateQuestion, id, text, targetSeconds),
    deleteQuestion: (id) => ipcRenderer.invoke(IPC.practiceDeleteQuestion, id),
    arm: (questionId) => ipcRenderer.invoke(IPC.practiceArm, questionId),
    cancel: () => ipcRenderer.invoke(IPC.practiceCancel),
    rescore: (attemptId) => ipcRenderer.invoke(IPC.practiceRescore, attemptId),
    deleteAttempt: (id) => ipcRenderer.invoke(IPC.practiceDeleteAttempt, id),
    listDocuments: () => ipcRenderer.invoke(IPC.practiceListDocuments),
    createDocument: (input) => ipcRenderer.invoke(IPC.practiceCreateDocument, input),
    updateDocument: (id, input) => ipcRenderer.invoke(IPC.practiceUpdateDocument, id, input),
    deleteDocument: (id) => ipcRenderer.invoke(IPC.practiceDeleteDocument, id),
    onChanged: (callback) => subscribe(IPC.practiceChanged, callback)
  },
  personalCoaches: {
    list: () => ipcRenderer.invoke(IPC.personalCoachesList),
    view: (id) => ipcRenderer.invoke(IPC.personalCoachesView, id),
    create: (input) => ipcRenderer.invoke(IPC.personalCoachesCreate, input),
    update: (id, input) => ipcRenderer.invoke(IPC.personalCoachesUpdate, id, input),
    remove: (id) => ipcRenderer.invoke(IPC.personalCoachesDelete, id),
    send: (id, text, setId) => ipcRenderer.invoke(IPC.personalCoachesSend, id, text, setId),
    startVoice: () => ipcRenderer.invoke(IPC.personalCoachesVoiceStart),
    stopVoice: () => ipcRenderer.invoke(IPC.personalCoachesVoiceStop),
    cancelVoice: () => ipcRenderer.invoke(IPC.personalCoachesVoiceCancel)
  },
  overlay: {
    onState: (callback) => subscribe(IPC.overlayState, callback),
    onLevel: (callback) => subscribe(IPC.overlayLevel, callback),
    openSettings: () => ipcRenderer.send(IPC.overlayOpenSettings)
  },
  recorder: {
    onStart: (callback) => subscribe(IPC.recorderStart, callback),
    onStop: (callback) => subscribe(IPC.recorderStop, callback),
    sendStarted: () => ipcRenderer.send(IPC.recorderStarted),
    sendResult: (wav, durationMs) => ipcRenderer.send(IPC.recorderResult, wav, durationMs),
    sendLevel: (level) => ipcRenderer.send(IPC.recorderLevel, level),
    sendError: (message) => ipcRenderer.send(IPC.recorderError, message)
  },
  system: {
    isWisprFlowRunning: () => ipcRenderer.invoke(IPC.systemWisprRunning)
  },
  update: {
    status: () => ipcRenderer.invoke(IPC.updateStatus),
    start: () => ipcRenderer.invoke(IPC.updateStart),
    onChanged: (callback) => subscribe(IPC.updateChanged, callback)
  },
  release: {
    status: () => ipcRenderer.invoke(IPC.releaseStatus),
    check: () => ipcRenderer.invoke(IPC.releaseCheck),
    install: () => ipcRenderer.invoke(IPC.releaseInstall),
    onChanged: (callback) => subscribe(IPC.releaseChanged, callback)
  },
  navigation: {
    onOpenSettings: (callback) => subscribe(IPC.navigateSettings, callback),
    onOpenNotetaker: (callback) => subscribe(IPC.navigateNotetaker, callback)
  },
  notes: {
    list: () => ipcRenderer.invoke(IPC.notesList),
    get: (id) => ipcRenderer.invoke(IPC.notesGet, id),
    rename: (id, title) => ipcRenderer.invoke(IPC.notesRename, id, title),
    remove: (id) => ipcRenderer.invoke(IPC.notesRemove, id),
    summarize: (id) => ipcRenderer.invoke(IPC.notesSummarize, id),
    onChanged: (callback) => subscribe(IPC.notesChanged, callback)
  },
  notetaker: {
    start: () => ipcRenderer.invoke(IPC.notetakerStart),
    state: () => ipcRenderer.invoke(IPC.notetakerState),
    pause: () => ipcRenderer.invoke(IPC.notetakerPause),
    resume: () => ipcRenderer.invoke(IPC.notetakerResume),
    stop: () => ipcRenderer.invoke(IPC.notetakerStop),
    back: () => ipcRenderer.send(IPC.notetakerBack),
    onState: (callback) => subscribe(IPC.notetakerStateChanged, callback),
    onSegment: (callback) => subscribe(IPC.notetakerSegment, callback)
  },
  noteCapture: {
    onStart: (callback) => subscribe(IPC.noteCaptureStart, callback),
    onPause: (callback) => subscribe(IPC.noteCapturePause, callback),
    onResume: (callback) => subscribe(IPC.noteCaptureResume, callback),
    onStop: (callback) => subscribe(IPC.noteCaptureStop, callback),
    sendStarted: (systemAudio) => ipcRenderer.send(IPC.noteCaptureStarted, systemAudio),
    sendChunk: (speaker, startedMs, wav, durationMs) => ipcRenderer.send(IPC.noteCaptureChunk, speaker, startedMs, wav, durationMs),
    sendStopped: () => ipcRenderer.send(IPC.noteCaptureStopped),
    sendError: (message) => ipcRenderer.send(IPC.noteCaptureError, message)
  }
}

contextBridge.exposeInMainWorld('transcriptor', api)
