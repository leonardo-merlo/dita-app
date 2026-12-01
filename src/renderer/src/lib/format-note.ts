import type { NoteSegment, NoteSpeaker, NoteSummary } from '@shared/notes'

export interface NoteTextLabels {
  you: string
  others: string
  summary: string
  actionItems: string
  transcript: string
}

export function formatOffset(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0')
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return hours > 0 ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`
}

export function speakerLabel(speaker: NoteSpeaker, labels: Pick<NoteTextLabels, 'you' | 'others'>): string {
  return speaker === 'me' ? labels.you : labels.others
}

export function transcriptAsText(segments: Pick<NoteSegment, 'startedMs' | 'speaker' | 'text'>[], labels: NoteTextLabels): string {
  return segments.map((segment) => `[${formatOffset(segment.startedMs)}] ${speakerLabel(segment.speaker, labels)}: ${segment.text}`).join('\n')
}

/** The whole note as plain text for the clipboard: title, summary when there is one, then the transcript. */
export function noteAsText(
  note: { title: string; summary: NoteSummary | null; segments: Pick<NoteSegment, 'startedMs' | 'speaker' | 'text'>[] },
  labels: NoteTextLabels
): string {
  const parts = [note.title]
  if (note.summary) {
    parts.push(`${labels.summary}\n${note.summary.summary}`)
    if (note.summary.actionItems.length > 0) parts.push(`${labels.actionItems}\n${note.summary.actionItems.map((item) => `- ${item}`).join('\n')}`)
  }
  if (note.segments.length > 0) parts.push(`${labels.transcript}\n${transcriptAsText(note.segments, labels)}`)
  return parts.join('\n\n')
}
