import type { NoteSpeaker, NoteSummary } from '@shared/notes'
import { encodeWav } from '@shared/wav'
import type { Transcriber } from '../transcription/transcriber'
import type { AudioChunk } from './chunk-pipeline'
import type { NoteModel } from './groq-note-model'
import type { NoteCapture } from './notetaker-service'

export const FAKE_NOTE_TITLE = 'Fake project sync'
export const FAKE_NOTE_SUMMARY: NoteSummary = { summary: 'Fake summary of the meeting.', actionItems: ['Send the fake report'] }
export const FAKE_NOTE_SEGMENTS: ReadonlyArray<{ speaker: NoteSpeaker; startedMs: number; text: string }> = [
  { speaker: 'me', startedMs: 0, text: 'Hello, can everyone hear me?' },
  { speaker: 'others', startedMs: 2_000, text: 'Yes, loud and clear.' },
  { speaker: 'me', startedMs: 5_000, text: 'Great, let us review the project.' }
]

const RATE = 16_000

function tone(amplitude = 0.5): Buffer {
  const samples = new Float32Array(RATE)
  for (let index = 0; index < samples.length; index++) samples[index] = amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
  return Buffer.from(encodeWav(samples, RATE))
}

// Like the real capture, the system sound keeps sending (silent) chunks, so the microphone segments are handed out.
const TRAILING_SILENCE: AudioChunk = { speaker: 'others', startedMs: 3_000, durationMs: 9_000, wav: tone(0) }

/** Only used when TRANSCRIPTOR_FAKE_NOTETAKER=1: sends one tone chunk per fake segment, then system silence, instead of recording. */
export class FakeNoteCapture implements NoteCapture {
  constructor(private readonly onChunk: (chunk: AudioChunk) => void) {}

  async start(): Promise<{ systemAudio: boolean }> {
    setTimeout(() => {
      for (const segment of FAKE_NOTE_SEGMENTS) this.onChunk({ speaker: segment.speaker, startedMs: segment.startedMs, durationMs: 1_000, wav: tone() })
      this.onChunk(TRAILING_SILENCE)
    }, 0)
    return { systemAudio: true }
  }

  pause(): void {
    return undefined
  }

  resume(): void {
    return undefined
  }

  async stop(): Promise<void> {
    return undefined
  }
}

/** Answers the fake chunks in order with the texts of FAKE_NOTE_SEGMENTS. */
export class FakeNoteTranscriber implements Transcriber {
  private calls = 0

  async transcribe(): Promise<{ text: string; engine: 'groq' }> {
    const segment = FAKE_NOTE_SEGMENTS[this.calls++ % FAKE_NOTE_SEGMENTS.length]
    return { text: segment?.text ?? '', engine: 'groq' }
  }
}

export class FakeNoteModel implements NoteModel {
  async title(): Promise<string> {
    return FAKE_NOTE_TITLE
  }

  async summarize(): Promise<NoteSummary> {
    return FAKE_NOTE_SUMMARY
  }

  async notesForPart(part: string): Promise<string> {
    return part.slice(0, 40)
  }

  async combine(): Promise<NoteSummary> {
    return FAKE_NOTE_SUMMARY
  }
}
