export type NoteSpeaker = 'me' | 'others'

export interface NoteSegment {
  id: number
  noteId: number
  startedMs: number
  speaker: NoteSpeaker
  text: string
}

export interface NoteSummary {
  summary: string
  actionItems: string[]
}

export interface NoteListItem {
  id: number
  title: string
  createdAt: string
  endedAt: string | null
  durationMs: number
}

export interface NoteDetail extends NoteListItem {
  summary: NoteSummary | null
  segments: NoteSegment[]
}

export type NotetakerStatus = 'idle' | 'starting' | 'recording' | 'paused' | 'finishing' | 'stopped'
export type SystemAudioStatus = 'pending' | 'on' | 'unavailable'

export interface NotetakerState {
  status: NotetakerStatus
  noteId: number | null
  title: string | null
  startedAt: string | null
  /** Recorded time before the current run, so the timer can keep counting across pauses. */
  elapsedMs: number
  /** Epoch ms when the current run started, or null while paused or stopped. */
  runningSince: number | null
  systemAudio: SystemAudioStatus
  error: string | null
  /** Why the Transcriber stopped by itself, or null when the user stopped it. */
  autoStopped: AutoStopReason | null
}

export type AutoStopReason = 'silence' | 'limit'

export const NOTE_TITLE_MAX_LENGTH = 200

export function isNoteSpeaker(value: unknown): value is NoteSpeaker {
  return value === 'me' || value === 'others'
}
