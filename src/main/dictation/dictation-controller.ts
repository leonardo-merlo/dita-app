import Groq from 'groq-sdk'
import type { AppSettings, DictationRecord, DictionaryEntry, OverlayState, Snippet } from '@shared/types'
import { countWords, messageOf } from '@shared/text'
import type { TextCleaner } from '../cleanup/groq-text-cleaner'
import { cleanupContextFor, type CleanupContext } from '../personalization/cleanup-prompt'
import { applyTextRules } from '../personalization/text-rules'
import { buildVocabularyHint } from '../personalization/vocabulary-hint'
import { isLikelyHintEcho, isSilent, measureWav, trimTrailingSilence } from './audio-level'
import type { AudioFiles } from '../storage/audio-files'
import type { HistoryStore } from '../storage/history-store'
import { MissingApiKeyError, type TranscriptionResult, type Transcriber } from '../transcription/transcriber'
import type { OverlayDisplay } from '../windows/overlay-presenter'
import type { CapturedAnswer } from '../practice/practice-capture'

export interface RecordedAudio {
  wav: Buffer
  durationMs: number
}

export interface AudioRecorder {
  start(deviceId: string): Promise<void>
  stop(): Promise<RecordedAudio>
}

export interface PasteOptions {
  // Leaves the pasted text in the clipboard instead of putting the previous content back.
  keepInClipboard: boolean
}

export interface Paster {
  paste(text: string, options?: PasteOptions): Promise<void>
}

export interface AnswerCapture {
  claim(): { language: string } | null
  deliver(answer: CapturedAnswer): boolean
  release(): void
}

export interface Personalization {
  entries: DictionaryEntry[]
  snippets: Snippet[]
}

export interface ControllerDeps {
  recorder: AudioRecorder
  transcriber: Transcriber
  cleaner: TextCleaner
  paster: Paster
  history: HistoryStore
  audioFiles: AudioFiles
  getSettings: () => AppSettings
  getPersonalization: () => Personalization
  isBusyElsewhere: () => boolean
  overlay: OverlayDisplay
  onHistoryChanged: () => void
  onSessionEnded: () => void
  now: () => Date
  setTimer: (callback: () => void, ms: number) => () => void
  capture?: AnswerCapture
}

export type ControllerPhase = 'idle' | 'starting' | 'recording' | 'processing'

export const MIN_DURATION_MS = 500
export const MAX_DURATION_MS = 600_000
export const NO_SPEECH_MESSAGE = 'No speech heard — check your microphone'
export const CONNECTION_FAILED_MESSAGE = 'Could not reach Groq — check your internet and retry from your history'
const DONE_VISIBLE_MS = 1_000
const CANCELLED_VISIBLE_MS = 1_000
const ERROR_VISIBLE_MS = 5_000

interface ProcessOutcome {
  record: DictationRecord
  error: unknown
}

export class DictationController {
  private phase: ControllerPhase = 'idle'
  private stopRequestedWhileStarting = false
  private cancelMaxTimer: (() => void) | null = null
  private readonly retrying = new Set<number>()
  private claimed: { language: string } | null = null

  constructor(private readonly deps: ControllerDeps) {}

  get currentPhase(): ControllerPhase {
    return this.phase
  }

  async start(): Promise<boolean> {
    if (this.phase !== 'idle') {
      if (this.phase !== 'recording') this.deps.onSessionEnded()
      return false
    }
    if (this.deps.isBusyElsewhere()) {
      this.deps.onSessionEnded()
      return false
    }
    this.phase = 'starting'
    this.stopRequestedWhileStarting = false
    try {
      await this.deps.recorder.start(this.deps.getSettings().microphoneId)
    } catch (error) {
      this.phase = 'idle'
      this.stopRequestedWhileStarting = false
      this.deps.onSessionEnded()
      this.showError(`Microphone unavailable: ${messageOf(error)}`, null)
      return false
    }
    this.claimed = this.deps.capture?.claim() ?? null
    if (this.stopRequestedWhileStarting) {
      this.stopRequestedWhileStarting = false
      this.phase = 'recording'
      await this.stop()
      return false
    }
    this.phase = 'recording'
    this.show({ kind: 'recording' })
    this.cancelMaxTimer = this.deps.setTimer(() => void this.stop(), MAX_DURATION_MS)
    return true
  }

  async stop(): Promise<void> {
    if (this.phase === 'starting') {
      this.stopRequestedWhileStarting = true
      return
    }
    if (this.phase !== 'recording') return
    this.phase = 'processing'
    this.cancelMaxTimer?.()
    this.cancelMaxTimer = null
    this.deps.onSessionEnded()
    try {
      await this.finishRecording()
    } finally {
      this.phase = 'idle'
    }
  }

  async cancel(): Promise<boolean> {
    if (this.phase !== 'recording') return false
    this.phase = 'processing'
    this.cancelMaxTimer?.()
    this.cancelMaxTimer = null
    this.deps.onSessionEnded()
    const claimed = this.claimed
    this.claimed = null
    try {
      await this.deps.recorder.stop()
    } catch {
      // The audio is discarded either way.
    } finally {
      if (claimed !== null) this.deps.capture?.release()
      this.phase = 'idle'
    }
    this.deps.overlay.showFor({ kind: 'cancelled' }, CANCELLED_VISIBLE_MS)
    return true
  }

  async retry(id: number): Promise<DictationRecord> {
    if (this.phase !== 'idle') throw new Error('Finish the current dictation before retrying')
    if (this.retrying.has(id)) throw new Error('This dictation is already being retried')
    const record = this.deps.history.get(id)
    if (!record) throw new Error(`Dictation ${id} not found`)
    const wav = record.audioPath ? this.deps.audioFiles.read(record.audioPath) : null
    if (!wav) throw new Error('The audio for this dictation was already deleted')
    this.retrying.add(id)
    try {
      const outcome = await this.process(id, wav, record.durationMs)
      return outcome.record
    } finally {
      this.retrying.delete(id)
    }
  }

  private async finishRecording(): Promise<void> {
    const claimed = this.claimed
    this.claimed = null
    try {
      await this.recordAndPaste(claimed?.language ?? null)
    } finally {
      if (claimed !== null) this.deps.capture?.release()
    }
  }

  private async recordAndPaste(language: string | null): Promise<void> {
    let audio: RecordedAudio
    try {
      audio = await this.deps.recorder.stop()
    } catch (error) {
      this.showError(`Recording failed: ${messageOf(error)}`, null)
      return
    }
    if (audio.durationMs < MIN_DURATION_MS) {
      this.show({ kind: 'hidden' })
      return
    }
    if (isSilent(measureWav(audio.wav))) {
      this.showError(NO_SPEECH_MESSAGE, null)
      return
    }
    this.show({ kind: 'processing' })

    let id: number
    try {
      id = this.deps.history.create({ createdAt: this.deps.now().toISOString(), durationMs: audio.durationMs }).id
    } catch (error) {
      this.showError(`Could not save the dictation: ${messageOf(error)}`, null)
      return
    }
    try {
      this.deps.history.update(id, { audioPath: this.deps.audioFiles.save(id, audio.wav) })
    } catch (error) {
      this.markFailed(id, error)
      this.showError(`Could not save the recording: ${messageOf(error)}`, null)
      return
    }
    this.deps.onHistoryChanged()

    const outcome = await this.process(id, audio.wav, audio.durationMs, language)
    if (outcome.error !== null) {
      this.showFailure(outcome.error)
      return
    }
    const answer = { dictationId: id, rawText: outcome.record.rawText ?? '', durationMs: audio.durationMs, wav: audio.wav }
    if (language !== null) {
      let delivered: boolean
      try {
        delivered = this.deps.capture?.deliver(answer) === true
      } catch {
        this.showError('Could not save your answer — the text is in your history', null)
        return
      }
      if (delivered) {
        this.deps.overlay.showFor({ kind: 'done' }, DONE_VISIBLE_MS)
        return
      }
    }
    if (!outcome.record.finalText) {
      this.showError(NO_SPEECH_MESSAGE, null)
      return
    }
    try {
      await this.deps.paster.paste(outcome.record.finalText, { keepInClipboard: true })
    } catch (error) {
      this.showError(`Could not paste: ${messageOf(error)} — the text is in your history`, null)
      return
    }
    this.deps.overlay.showFor({ kind: 'done' }, DONE_VISIBLE_MS)
  }

  private async process(id: number, wav: Buffer, durationMs: number, language: string | null = null): Promise<ProcessOutcome> {
    try {
      const settings = this.deps.getSettings()
      const { entries, snippets } = this.readPersonalization()
      const hint = buildVocabularyHint(entries)
      const transcription: TranscriptionResult = await this.deps.transcriber.transcribe(trimTrailingSilence(wav), {
        language: language ?? settings.language,
        durationMs,
        prompt: hint
      })
      const rawText = isLikelyHintEcho(transcription.text, entries, measureWav(wav), hint) ? '' : transcription.text
      this.deps.history.update(id, {
        status: 'transcribed',
        rawText,
        engine: transcription.engine,
        error: null
      })
      const cleaned =
        settings.cleanupEnabled && rawText !== ''
          ? await this.cleanOrRaw(rawText, cleanupContextFor(settings.style, entries, snippets))
          : rawText
      const finalText = this.applyRulesOrKeep(cleaned, entries, snippets)
      const record = this.deps.history.update(id, { status: 'done', finalText, wordCount: countWords(finalText) })
      this.deps.onHistoryChanged()
      return { record, error: null }
    } catch (error) {
      return { record: this.markFailed(id, error), error }
    }
  }

  private readPersonalization(): Personalization {
    try {
      return this.deps.getPersonalization()
    } catch {
      return { entries: [], snippets: [] }
    }
  }

  private applyRulesOrKeep(text: string, entries: DictionaryEntry[], snippets: Snippet[]): string {
    try {
      return applyTextRules(text, entries, snippets)
    } catch {
      return text
    }
  }

  private async cleanOrRaw(raw: string, context: CleanupContext): Promise<string> {
    try {
      return await this.deps.cleaner.clean(raw, context)
    } catch {
      return raw
    }
  }

  private markFailed(id: number, error: unknown): DictationRecord {
    const record = this.deps.history.update(id, { status: 'failed', error: messageOf(error) })
    this.deps.onHistoryChanged()
    return record
  }

  private showFailure(error: unknown): void {
    if (error instanceof MissingApiKeyError || error instanceof Groq.AuthenticationError) {
      this.showError('Check your Groq API key in Settings', 'open-settings')
    } else if (error instanceof Groq.APIConnectionError) {
      this.showError(CONNECTION_FAILED_MESSAGE, null)
    } else {
      this.showError('Transcription failed — retry it from your history', null)
    }
  }

  private showError(message: string, action: 'open-settings' | null): void {
    this.deps.overlay.showFor({ kind: 'error', message, action }, ERROR_VISIBLE_MS)
  }

  private show(state: OverlayState): void {
    this.deps.overlay.show(state)
  }
}
