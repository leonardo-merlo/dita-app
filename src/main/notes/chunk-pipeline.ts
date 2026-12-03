import type { NoteSpeaker } from '@shared/notes'
import { isSilent, measureWav } from '../dictation/audio-level'
import type { Transcriber } from '../transcription/transcriber'
import type { NewSegment } from './note-store'
import { ECHO_WINDOW_MS, isEchoOfOthers, isSilenceHallucination, type TimedText } from './transcript-filters'

export interface AudioChunk {
  speaker: NoteSpeaker
  /** Recorded time since the note started (pauses excluded) at the first sample of the chunk. */
  startedMs: number
  durationMs: number
  wav: Buffer
}

export interface ChunkPipelineDeps {
  transcriber: Transcriber
  getLanguage: () => string
  onSegment: (segment: NewSegment) => void
  log: (error: unknown) => void
}

interface HeldSegment {
  segment: NewSegment
  endMs: number
}

// System segments older than this can no longer match a held microphone segment.
const OTHERS_KEPT_MS = 60_000
// If the system sound stops arriving (the shared audio ended), a microphone segment is not held longer than this.
const MAX_HOLD_MS = 20_000

/**
 * Transcribes chunks as soon as they arrive, in parallel, but hands out the segments in arrival order.
 * A silent chunk is skipped without calling the transcriber, a failed chunk is logged and dropped, and so is a
 * transcript Whisper invents on silence. With the system sound on, a microphone segment waits until the system
 * sound around it is transcribed, and is dropped when it only repeats it (the microphone heard the speakers).
 */
export class ChunkPipeline {
  private tail: Promise<void> = Promise.resolve()
  private systemAudio = false
  private othersProgressMs = 0
  private meProgressMs = 0
  private others: TimedText[] = []
  private held: HeldSegment[] = []

  constructor(private readonly deps: ChunkPipelineDeps) {}

  /** Turns on the echo check, which only makes sense when the system sound is recorded too. */
  setSystemAudio(on: boolean): void {
    this.systemAudio = on
  }

  push(chunk: AudioChunk): void {
    const pending = this.transcribe(chunk)
    this.tail = this.tail.then(async () => this.handOut(chunk, await pending))
  }

  /** Resolves once every pushed chunk has been handed out or dropped. */
  drain(): Promise<void> {
    this.tail = this.tail.then(() => this.release(Number.POSITIVE_INFINITY))
    return this.tail
  }

  private handOut(chunk: AudioChunk, segment: NewSegment | null): void {
    const endMs = chunk.startedMs + chunk.durationMs
    if (!this.systemAudio) {
      if (segment !== null) this.deps.onSegment(segment)
      return
    }
    if (chunk.speaker === 'me') {
      this.meProgressMs = Math.max(this.meProgressMs, endMs)
      if (segment !== null) this.held.push({ segment, endMs })
      this.release(this.othersProgressMs)
      return
    }
    this.othersProgressMs = Math.max(this.othersProgressMs, endMs)
    if (segment !== null) {
      this.others.push({ startedMs: segment.startedMs, endMs, text: segment.text })
      this.others = this.others.filter((other) => other.endMs >= this.othersProgressMs - OTHERS_KEPT_MS)
    }
    this.release(this.othersProgressMs)
    if (segment !== null) this.deps.onSegment(segment)
  }

  /** Hands out the held microphone segments whose surrounding system sound is already transcribed. */
  private release(othersProgressMs: number): void {
    const ready = this.held.filter((held) => held.endMs + ECHO_WINDOW_MS <= othersProgressMs || held.endMs + MAX_HOLD_MS <= this.meProgressMs)
    if (ready.length === 0) return
    this.held = this.held.filter((held) => !ready.includes(held))
    for (const { segment, endMs } of ready) {
      if (!isEchoOfOthers({ startedMs: segment.startedMs, endMs, text: segment.text }, this.others)) this.deps.onSegment(segment)
    }
  }

  private async transcribe(chunk: AudioChunk): Promise<NewSegment | null> {
    if (chunk.durationMs <= 0 || isSilent(measureWav(chunk.wav))) return null
    try {
      const { text } = await this.deps.transcriber.transcribe(chunk.wav, { language: this.deps.getLanguage(), durationMs: chunk.durationMs })
      const trimmed = text.trim()
      return trimmed === '' || isSilenceHallucination(trimmed) ? null : { startedMs: chunk.startedMs, speaker: chunk.speaker, text: trimmed }
    } catch (error) {
      this.deps.log(error)
      return null
    }
  }
}
