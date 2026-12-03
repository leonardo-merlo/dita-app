import type { Language } from '@shared/language'
import { NOTE_TITLE_MAX_LENGTH, type NoteDetail, type NoteListItem, type NoteSegment, type NoteSummary, type NotetakerState, type AutoStopReason } from '@shared/notes'
import { messageOf } from '@shared/text'
import type { AppSettings } from '@shared/types'
import { ChunkPipeline, type AudioChunk } from './chunk-pipeline'
import type { NoteModel } from './groq-note-model'
import { fallbackTitle, splitTranscript, SUMMARY_PART_CHARS, SUMMARY_TRANSCRIPT_CHARS, TITLE_TRANSCRIPT_CHARS, transcriptForModel } from './note-prompt'
import type { NoteStore } from './note-store'
import type { Transcriber } from '../transcription/transcriber'

export const NOTHING_TO_SUMMARIZE_MESSAGE = 'Nothing was transcribed yet.'
export const NOTE_IS_RECORDING_MESSAGE = 'Stop the notetaker before deleting this note.'

export interface NoteCapture {
  /** Starts the microphone and, when possible, the system audio. Rejects when the microphone fails. */
  start(): Promise<{ systemAudio: boolean }>
  pause(): void
  resume(): void
  /** Resolves after the last chunks were handed over. */
  stop(): Promise<void>
}

export interface NotetakerDeps {
  store: NoteStore
  capture: NoteCapture
  transcriber: Transcriber
  model: NoteModel
  getSettings: () => AppSettings
  getInterfaceLanguage: () => Language
  hasApiKey: () => boolean
  now: () => Date
  onState: (state: NotetakerState) => void
  onSegment: (segment: NoteSegment) => void
  onNotesChanged: () => void
  log: (error: unknown) => void
}

interface Session {
  noteId: number
  startedAt: Date
  pipeline: ChunkPipeline
  /** Recorded time (pauses excluded) of the latest segment that had text. */
  lastSpeechMs: number
}

const IDLE: NotetakerState = {
  status: 'idle',
  noteId: null,
  title: null,
  startedAt: null,
  elapsedMs: 0,
  runningSince: null,
  systemAudio: 'pending',
  error: null,
  autoStopped: null
}

const MINUTE_MS = 60_000

function toId(value: unknown): number {
  const id = Number(value)
  if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid note id')
  return id
}

function toTitle(value: unknown): string {
  const title = String(value ?? '').trim()
  if (title === '') throw new Error('The title cannot be empty')
  return title.slice(0, NOTE_TITLE_MAX_LENGTH)
}

export interface TitleInput {
  model: NoteModel
  segments: Pick<NoteSegment, 'startedMs' | 'speaker' | 'text'>[]
  language: string
  fallback: string
  hasApiKey: boolean
  log: (error: unknown) => void
}

/** Asks the AI for a short title, and falls back to the dated title without a key, a transcript or a usable answer. */
export async function generateTitle({ model, segments, language, fallback, hasApiKey, log }: TitleInput): Promise<string> {
  if (!hasApiKey || segments.length === 0) return fallback
  try {
    return (await model.title(transcriptForModel(segments, TITLE_TRANSCRIPT_CHARS), language)) ?? fallback
  } catch (error) {
    log(error)
    return fallback
  }
}

/**
 * A transcript that fits one request is summarized directly; a longer one is split into parts,
 * each part becomes short notes (one request at a time, to stay under the per-minute token limit),
 * and the notes are combined into the summary.
 */
async function summarizeTranscript(model: NoteModel, transcript: string, language: string): Promise<NoteSummary> {
  const parts = splitTranscript(transcript, SUMMARY_PART_CHARS)
  if (parts.length <= 1) return model.summarize(transcript, language)
  const notes: string[] = []
  for (const [index, part] of parts.entries()) notes.push(await model.notesForPart(part, language, index + 1, parts.length))
  return model.combine(notes, language)
}

export class NotetakerService {
  private current: NotetakerState = IDLE
  private session: Session | null = null

  constructor(private readonly deps: NotetakerDeps) {}

  state(): NotetakerState {
    return this.current
  }

  isActive(): boolean {
    return this.session !== null
  }

  async start(): Promise<NotetakerState> {
    if (this.session) return this.current
    const startedAt = this.deps.now()
    const note = this.deps.store.create(fallbackTitle(startedAt, this.deps.getInterfaceLanguage()), startedAt.toISOString())
    const pipeline = new ChunkPipeline({
      transcriber: this.deps.transcriber,
      getLanguage: () => this.deps.getSettings().language,
      onSegment: (segment) => {
        if (this.session?.noteId === note.id) this.session.lastSpeechMs = Math.max(this.session.lastSpeechMs, segment.startedMs)
        this.deps.onSegment(this.deps.store.addSegment(note.id, segment))
      },
      log: this.deps.log
    })
    this.session = { noteId: note.id, startedAt, pipeline, lastSpeechMs: 0 }
    this.setState({ ...IDLE, status: 'starting', noteId: note.id, startedAt: note.createdAt })
    this.deps.onNotesChanged()
    try {
      const { systemAudio } = await this.deps.capture.start()
      pipeline.setSystemAudio(systemAudio)
      this.setState({ ...this.current, status: 'recording', runningSince: this.deps.now().getTime(), systemAudio: systemAudio ? 'on' : 'unavailable' })
    } catch (error) {
      this.deps.log(error)
      this.session = null
      this.deps.store.remove(note.id)
      this.setState({ ...IDLE, error: messageOf(error) })
      this.deps.onNotesChanged()
    }
    return this.current
  }

  acceptChunk(chunk: AudioChunk): void {
    const session = this.session
    if (!session) return
    session.pipeline.push(chunk)
    const reason = this.autoStopReason(session, chunk.startedMs + chunk.durationMs)
    if (reason !== null) {
      this.stop(reason).catch((error: unknown) => this.deps.log(error))
    }
  }

  /** Compares recorded time (pauses excluded) with the limits, so a pause never counts as silence. */
  private autoStopReason(session: Session, recordedMs: number): AutoStopReason | null {
    if (this.current.status !== 'recording') return null
    const { notetakerSilenceStopMinutes, notetakerMaxMinutes } = this.deps.getSettings()
    if (notetakerMaxMinutes > 0 && recordedMs >= notetakerMaxMinutes * MINUTE_MS) return 'limit'
    if (notetakerSilenceStopMinutes > 0 && recordedMs - session.lastSpeechMs >= notetakerSilenceStopMinutes * MINUTE_MS) return 'silence'
    return null
  }

  pause(): NotetakerState {
    if (this.current.status !== 'recording') return this.current
    this.deps.capture.pause()
    this.setState({ ...this.current, status: 'paused', elapsedMs: this.elapsedNow(), runningSince: null })
    return this.current
  }

  resume(): NotetakerState {
    if (this.current.status !== 'paused') return this.current
    this.deps.capture.resume()
    this.setState({ ...this.current, status: 'recording', runningSince: this.deps.now().getTime() })
    return this.current
  }

  async stop(autoStopped: AutoStopReason | null = null): Promise<NotetakerState> {
    const session = this.session
    if (!session || (this.current.status !== 'recording' && this.current.status !== 'paused')) return this.current
    const durationMs = this.elapsedNow()
    this.setState({ ...this.current, status: 'finishing', elapsedMs: durationMs, runningSince: null, autoStopped })
    try {
      await this.deps.capture.stop()
    } catch (error) {
      this.deps.log(error)
    }
    await session.pipeline.drain()
    this.session = null
    const note = this.deps.store.get(session.noteId)
    if (!note) {
      this.setState(IDLE)
      return this.current
    }
    this.deps.store.finish(note.id, this.deps.now().toISOString(), durationMs)
    const title = await generateTitle({
      model: this.deps.model,
      segments: note.segments,
      language: this.deps.getSettings().language,
      fallback: note.title,
      hasApiKey: this.deps.hasApiKey(),
      log: this.deps.log
    })
    this.deps.store.rename(note.id, title)
    this.setState({ ...this.current, status: 'stopped', title })
    this.deps.onNotesChanged()
    return this.current
  }

  list(): NoteListItem[] {
    return this.deps.store.list()
  }

  get(rawId: unknown): NoteDetail {
    const note = this.deps.store.get(toId(rawId))
    if (!note) throw new Error('Note not found')
    return note
  }

  rename(rawId: unknown, rawTitle: unknown): NoteDetail {
    const id = toId(rawId)
    this.deps.store.rename(id, toTitle(rawTitle))
    if (this.current.noteId === id && this.current.status === 'stopped') this.setState({ ...this.current, title: toTitle(rawTitle) })
    this.deps.onNotesChanged()
    return this.get(id)
  }

  remove(rawId: unknown): void {
    const id = toId(rawId)
    if (this.session?.noteId === id) throw new Error(NOTE_IS_RECORDING_MESSAGE)
    this.deps.store.remove(id)
    if (this.current.noteId === id) this.setState(IDLE)
    this.deps.onNotesChanged()
  }

  async summarize(rawId: unknown): Promise<NoteDetail> {
    const note = this.get(rawId)
    if (note.segments.length === 0) throw new Error(NOTHING_TO_SUMMARIZE_MESSAGE)
    const summary = await summarizeTranscript(this.deps.model, transcriptForModel(note.segments, SUMMARY_TRANSCRIPT_CHARS), this.deps.getSettings().language)
    this.deps.store.setSummary(note.id, summary)
    this.deps.onNotesChanged()
    return this.get(note.id)
  }

  /** Closes notes that a crash left open, using their last segment as the length. */
  recoverInterrupted(): void {
    for (const note of this.deps.store.unfinished()) {
      const endedAt = new Date(new Date(note.startedAt).getTime() + note.lastSegmentMs)
      this.deps.store.finish(note.id, endedAt.toISOString(), note.lastSegmentMs)
    }
  }

  private elapsedNow(): number {
    const { elapsedMs, runningSince } = this.current
    return runningSince === null ? elapsedMs : elapsedMs + Math.max(0, this.deps.now().getTime() - runningSince)
  }

  private setState(next: NotetakerState): void {
    this.current = next
    this.deps.onState(next)
  }
}
