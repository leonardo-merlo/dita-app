import { ipcMain } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type { ApiKeyTestResult, AppSettings, InsightsView, TransformTryResult } from '@shared/types'
import type { CoachService } from '../coach/coach-service'
import type { CoachVoiceInput } from '../coaches/coach-voice-input'
import type { PersonalCoachService } from '../coaches/personal-coach-service'
import type { PracticeService } from '../practice/practice-service'
import type { DictationController } from '../dictation/dictation-controller'
import type { DictionaryStore } from '../personalization/dictionary-store'
import type { SnippetStore } from '../personalization/snippet-store'
import type { WisprImporter } from '../personalization/wispr-import'
import type { AudioFiles } from '../storage/audio-files'
import type { HistoryStore } from '../storage/history-store'
import type { SettingsStore } from '../storage/settings-store'
import type { LocalWhisperInstaller } from '../transcription/local-whisper-installer'
import type { TransformStore } from '../transforms/transform-store'

export interface IpcDeps {
  history: HistoryStore
  audioFiles: AudioFiles
  controller: DictationController
  settingsStore: SettingsStore
  installer: LocalWhisperInstaller
  dictionary: DictionaryStore
  snippets: SnippetStore
  wisprImport: WisprImporter
  transforms: TransformStore
  syncTransformShortcuts: () => void
  refusedShortcuts: () => number[]
  tryTransform: (prompt: unknown, text: unknown) => Promise<TransformTryResult>
  onSettingsChanged: (settings: AppSettings) => void
  testApiKey: () => Promise<ApiKeyTestResult>
  openSettings: () => void
  getInsights: (period: unknown) => Promise<InsightsView | null>
  coach: CoachService
  practice: PracticeService
  personalCoaches: PersonalCoachService
  coachVoice: CoachVoiceInput
  onHistoryChanged: () => void
  onCoachChanged: () => void
}

function toId(value: unknown, label = 'dictation'): number {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new Error(`Invalid ${label} id`)
  return id
}

export function registerIpc(deps: IpcDeps): void {
  ipcMain.handle(IPC.historyList, (_event, query: unknown) => deps.history.list(String(query ?? '')))
  ipcMain.handle(IPC.historyRetry, (_event, id: unknown) => deps.controller.retry(toId(id)))
  ipcMain.handle(IPC.historyRemove, (_event, rawId: unknown) => {
    const id = toId(rawId)
    const record = deps.history.get(id)
    if (record?.audioPath) deps.audioFiles.remove(record.audioPath)
    deps.history.remove(id)
  })
  ipcMain.handle(IPC.historyAudio, (_event, id: unknown) => {
    const record = deps.history.get(toId(id))
    const audio = record?.audioPath ? deps.audioFiles.read(record.audioPath) : null
    return audio ? audio.buffer.slice(audio.byteOffset, audio.byteOffset + audio.byteLength) : null
  })
  ipcMain.handle(IPC.settingsGet, () => deps.settingsStore.view())
  ipcMain.handle(IPC.settingsUpdate, (_event, patch: unknown) => {
    deps.onSettingsChanged(deps.settingsStore.update(patch))
    return deps.settingsStore.view()
  })
  ipcMain.handle(IPC.settingsSetApiKey, (_event, key: unknown) => {
    deps.settingsStore.setApiKey(String(key ?? '').trim() || null)
    return deps.settingsStore.view()
  })
  ipcMain.handle(IPC.settingsTestApiKey, () => deps.testApiKey())
  ipcMain.handle(IPC.localWhisperStatus, () => deps.installer.status())
  ipcMain.handle(IPC.localWhisperInstall, () => deps.installer.install())
  ipcMain.on(IPC.overlayOpenSettings, () => deps.openSettings())
  ipcMain.handle(IPC.dictionaryList, () => deps.dictionary.list())
  ipcMain.handle(IPC.dictionaryCreate, (_event, input: unknown) => deps.dictionary.create(input))
  ipcMain.handle(IPC.dictionaryUpdate, (_event, id: unknown, input: unknown) =>
    deps.dictionary.update(toId(id, 'dictionary entry'), input)
  )
  ipcMain.handle(IPC.dictionaryRemove, (_event, id: unknown) => deps.dictionary.remove(toId(id, 'dictionary entry')))
  ipcMain.handle(IPC.snippetsList, () => deps.snippets.list())
  ipcMain.handle(IPC.snippetsCreate, (_event, input: unknown) => deps.snippets.create(input))
  ipcMain.handle(IPC.snippetsUpdate, (_event, id: unknown, input: unknown) => deps.snippets.update(toId(id, 'snippet'), input))
  ipcMain.handle(IPC.snippetsRemove, (_event, id: unknown) => deps.snippets.remove(toId(id, 'snippet')))
  ipcMain.handle(IPC.wisprImportPreview, () => deps.wisprImport.preview())
  ipcMain.handle(IPC.wisprImportApply, (_event, selection: unknown) => {
    const result = deps.wisprImport.apply(selection)
    if (result.style) deps.onSettingsChanged(deps.settingsStore.get())
    if (result.transforms > 0) deps.syncTransformShortcuts()
    if (result.history > 0) deps.onHistoryChanged()
    return result
  })
  ipcMain.handle(IPC.transformsList, () => ({
    transforms: deps.transforms.list(),
    refusedShortcuts: deps.refusedShortcuts(),
    hasApiKey: deps.settingsStore.view().hasApiKey
  }))
  ipcMain.handle(IPC.transformsCreate, (_event, input: unknown) => {
    const created = deps.transforms.create(input)
    deps.syncTransformShortcuts()
    return created
  })
  ipcMain.handle(IPC.transformsUpdate, (_event, id: unknown, input: unknown) => {
    const updated = deps.transforms.update(toId(id, 'transform'), input)
    deps.syncTransformShortcuts()
    return updated
  })
  ipcMain.handle(IPC.transformsRemove, (_event, id: unknown) => {
    deps.transforms.remove(toId(id, 'transform'))
    deps.syncTransformShortcuts()
  })
  ipcMain.handle(IPC.transformsTry, (_event, prompt: unknown, text: unknown) => deps.tryTransform(prompt, text))
  ipcMain.handle(IPC.insightsGet, (_event, period: unknown) => deps.getInsights(period))
  ipcMain.handle(IPC.coachView, () => deps.coach.view())
  ipcMain.handle(IPC.coachReview, async () => {
    try {
      return await deps.coach.review()
    } catch (error) {
      console.error('[coach]', error)
      throw error
    } finally {
      deps.onCoachChanged()
    }
  })
  ipcMain.handle(IPC.coachGetReview, (_event, id: unknown) => deps.coach.getReview(id))
  ipcMain.handle(IPC.coachDeleteReview, (_event, id: unknown) => deps.coach.deleteReview(id))
  ipcMain.handle(IPC.coachStartFocus, (_event, reviewId: unknown, optionIndex: unknown, targetPercent: unknown) =>
    deps.coach.startFocus(reviewId, optionIndex, targetPercent)
  )
  ipcMain.handle(IPC.coachUpdateFocusTarget, (_event, targetPercent: unknown) => deps.coach.updateFocusTarget(targetPercent))
  ipcMain.handle(IPC.practiceView, () => deps.practice.view())
  ipcMain.handle(IPC.practiceGetSet, (_event, id: unknown) => deps.practice.getSet(id))
  ipcMain.handle(IPC.practiceGetQuestion, (_event, id: unknown) => deps.practice.getQuestion(id))
  ipcMain.handle(IPC.practiceGetAttempt, (_event, id: unknown) => deps.practice.getAttempt(id))
  ipcMain.handle(IPC.practiceCreateSet, (_event, input: unknown) => deps.practice.createSet(input))
  ipcMain.handle(IPC.practiceUpdateSet, (_event, id: unknown, input: unknown) => deps.practice.updateSet(id, input))
  ipcMain.handle(IPC.practiceDeleteSet, (_event, id: unknown) => deps.practice.deleteSet(id))
  ipcMain.handle(IPC.practiceCreateQuestion, (_event, setId: unknown, text: unknown, targetSeconds: unknown) =>
    deps.practice.createQuestion(setId, text, targetSeconds)
  )
  ipcMain.handle(IPC.practiceUpdateQuestion, (_event, id: unknown, text: unknown, targetSeconds: unknown) =>
    deps.practice.updateQuestion(id, text, targetSeconds)
  )
  ipcMain.handle(IPC.practiceDeleteQuestion, (_event, id: unknown) => deps.practice.deleteQuestion(id))
  ipcMain.handle(IPC.practiceArm, (_event, questionId: unknown) => deps.practice.arm(questionId))
  ipcMain.handle(IPC.practiceCancel, () => deps.practice.cancel())
  ipcMain.handle(IPC.practiceRescore, (_event, attemptId: unknown) => deps.practice.rescore(attemptId))
  ipcMain.handle(IPC.practiceDeleteAttempt, (_event, id: unknown) => deps.practice.deleteAttempt(id))
  ipcMain.handle(IPC.practiceListDocuments, () => deps.practice.listDocuments())
  ipcMain.handle(IPC.practiceCreateDocument, (_event, input: unknown) => deps.practice.createDocument(input))
  ipcMain.handle(IPC.practiceUpdateDocument, (_event, id: unknown, input: unknown) => deps.practice.updateDocument(id, input))
  ipcMain.handle(IPC.practiceDeleteDocument, (_event, id: unknown) => deps.practice.deleteDocument(id))
  ipcMain.handle(IPC.personalCoachesList, () => deps.personalCoaches.list())
  ipcMain.handle(IPC.personalCoachesView, (_event, id: unknown) => deps.personalCoaches.view(id))
  ipcMain.handle(IPC.personalCoachesCreate, (_event, input: unknown) => deps.personalCoaches.create(input))
  ipcMain.handle(IPC.personalCoachesUpdate, (_event, id: unknown, input: unknown) => deps.personalCoaches.update(id, input))
  ipcMain.handle(IPC.personalCoachesDelete, (_event, id: unknown) => deps.personalCoaches.delete(id))
  ipcMain.handle(IPC.personalCoachesSend, async (_event, id: unknown, text: unknown, setId: unknown) => {
    try {
      return await deps.personalCoaches.send(id, text, setId)
    } catch (error) {
      console.error('[coaches]', error)
      throw error
    }
  })
  ipcMain.handle(IPC.personalCoachesVoiceStart, () => deps.coachVoice.start())
  ipcMain.handle(IPC.personalCoachesVoiceStop, () => deps.coachVoice.stop())
  ipcMain.handle(IPC.personalCoachesVoiceCancel, () => deps.coachVoice.cancel())
}
