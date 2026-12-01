import type { NoteSpeaker } from '@shared/notes'
import { isSilent, measureWav } from '../dictation/audio-level'
import type { Transcriber } from '../transcription/transcriber'
import type { NewSegment } from './note-store'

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

/**
 * Transcribes chunks as soon as they arrive, in parallel, but hands out the segments in arrival order.
 * A silent chunk is skipped without calling the transcriber, and a failed chunk is logged and dropped.
 */
export class ChunkPipeline {
  private tail: Promise<void> = Promise.resolve()

  constructor(private readonly deps: ChunkPipelineDeps) {}

  push(chunk: AudioChunk): void {
    const pending = this.transcribe(chunk)
    this.tail = this.tail.then(async () => {
      const segment = await pending
      if (segment !== null) this.deps.onSegment(segment)
    })
  }

  /** Resolves once every pushed chunk has been handed out or dropped. */
  drain(): Promise<void> {
    return this.tail
  }

  private async transcribe(chunk: AudioChunk): Promise<NewSegment | null> {
    if (chunk.durationMs <= 0 || isSilent(measureWav(chunk.wav))) return null
    try {
      const { text } = await this.deps.transcriber.transcribe(chunk.wav, { language: this.deps.getLanguage(), durationMs: chunk.durationMs })
      const trimmed = text.trim()
      return trimmed === '' ? null : { startedMs: chunk.startedMs, speaker: chunk.speaker, text: trimmed }
    } catch (error) {
      this.deps.log(error)
      return null
    }
  }
}
