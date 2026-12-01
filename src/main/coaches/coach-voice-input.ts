import { messageOf } from '@shared/text'
import { isSilent, measureWav } from '../dictation/audio-level'
import { MIN_DURATION_MS, type AudioRecorder } from '../dictation/dictation-controller'
import { MissingApiKeyError, type Transcriber } from '../transcription/transcriber'

export const DICTATION_BUSY_MESSAGE = 'Finish the current dictation first'
export const ALREADY_RECORDING_MESSAGE = 'Already recording'
export const NOT_RECORDING_MESSAGE = 'Not recording'
export const NO_SPEECH_MESSAGE = 'No speech detected. Try again.'
export const VOICE_NO_API_KEY_MESSAGE = 'Add your Groq API key in Settings'

type VoicePhase = 'idle' | 'starting' | 'recording' | 'transcribing'

export interface CoachVoiceDeps {
  recorder: AudioRecorder
  transcriber: Transcriber
  isDictating: () => boolean
  getSettings: () => { microphoneId: string; language: string }
}

/** Records a chat message with the dictation recorder and returns its transcript instead of pasting it. */
export class CoachVoiceInput {
  private phase: VoicePhase = 'idle'

  constructor(private readonly deps: CoachVoiceDeps) {}

  get busy(): boolean {
    return this.phase !== 'idle'
  }

  async start(): Promise<void> {
    if (this.phase !== 'idle') throw new Error(ALREADY_RECORDING_MESSAGE)
    if (this.deps.isDictating()) throw new Error(DICTATION_BUSY_MESSAGE)
    this.phase = 'starting'
    try {
      await this.deps.recorder.start(this.deps.getSettings().microphoneId)
    } catch (error) {
      this.phase = 'idle'
      throw new Error(`Microphone unavailable: ${messageOf(error)}`, { cause: error })
    }
    this.phase = 'recording'
  }

  async stop(): Promise<string> {
    if (this.phase !== 'recording') throw new Error(NOT_RECORDING_MESSAGE)
    this.phase = 'transcribing'
    try {
      const audio = await this.deps.recorder.stop()
      if (audio.durationMs < MIN_DURATION_MS || isSilent(measureWav(audio.wav))) throw new Error(NO_SPEECH_MESSAGE)
      let text: string
      try {
        text = (await this.deps.transcriber.transcribe(audio.wav, { language: this.deps.getSettings().language, durationMs: audio.durationMs })).text.trim()
      } catch (error) {
        if (error instanceof MissingApiKeyError) throw new Error(VOICE_NO_API_KEY_MESSAGE, { cause: error })
        throw new Error(`Transcription failed: ${messageOf(error)}`, { cause: error })
      }
      if (text === '') throw new Error(NO_SPEECH_MESSAGE)
      return text
    } finally {
      this.phase = 'idle'
    }
  }

  /** Stops a recording without transcribing it, for example when the user leaves the coach page. */
  async cancel(): Promise<void> {
    if (this.phase !== 'recording') return
    this.phase = 'transcribing'
    try {
      await this.deps.recorder.stop()
    } catch {
      // The recording is discarded anyway.
    } finally {
      this.phase = 'idle'
    }
  }
}
