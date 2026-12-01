import { useEffect, useState } from 'react'
import type { NoteDetail, NoteSegment } from '@shared/notes'

function withSegment(note: NoteDetail, segment: NoteSegment): NoteDetail {
  if (note.segments.some((existing) => existing.id === segment.id)) return note
  const segments = [...note.segments, segment].sort((a, b) => a.startedMs - b.startedMs || a.id - b.id)
  return { ...note, segments }
}

/** Loads a note and keeps it current: reloads when notes change and appends segments as they are transcribed. */
export function useNote(noteId: number | null): [NoteDetail | null, (note: NoteDetail) => void] {
  const [note, setNote] = useState<NoteDetail | null>(null)

  useEffect(() => {
    setNote(null)
    if (noteId === null) return undefined
    let alive = true
    const load = (): void => {
      window.transcriptor.notes
        .get(noteId)
        .then((loaded) => {
          if (alive) setNote(loaded)
        })
        .catch(() => {
          if (alive) setNote(null)
        })
    }
    load()
    const stopChanged = window.transcriptor.notes.onChanged(load)
    const stopSegments = window.transcriptor.notetaker.onSegment((segment) => {
      if (alive && segment.noteId === noteId) setNote((current) => (current ? withSegment(current, segment) : current))
    })
    return () => {
      alive = false
      stopChanged()
      stopSegments()
    }
  }, [noteId])

  return [note, setNote]
}
