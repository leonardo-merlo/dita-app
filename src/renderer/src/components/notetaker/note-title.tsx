import { messageOf } from '@shared/text'
import { NOTE_TITLE_MAX_LENGTH, type NoteDetail } from '@shared/notes'
import { useState, type JSX } from 'react'
import { Input } from '@renderer/components/ui/input'
import { useT } from '@renderer/i18n/preferences'

interface NoteTitleProps {
  note: NoteDetail
  onRenamed: (note: NoteDetail) => void
  onError: (message: string) => void
}

/** The note title as a heading; clicking it turns it into a field that saves on Enter or when it loses focus. */
export function NoteTitle({ note, onRenamed, onError }: NoteTitleProps): JSX.Element {
  const t = useT()
  const [draft, setDraft] = useState<string | null>(null)

  const save = async (): Promise<void> => {
    if (draft === null) return
    const title = draft.trim()
    setDraft(null)
    if (title === '' || title === note.title) return
    try {
      onRenamed(await window.transcriptor.notes.rename(note.id, title))
    } catch (renameError) {
      onError(t.common.couldNotSave(messageOf(renameError)))
    }
  }

  if (draft !== null) {
    return (
      <Input
        autoFocus
        data-testid="note-title-input"
        aria-label={t.notetaker.titleLabel}
        maxLength={NOTE_TITLE_MAX_LENGTH}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => void save()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void save()
          if (event.key === 'Escape') setDraft(null)
        }}
        className="w-full text-base font-semibold"
      />
    )
  }
  return (
    <button
      type="button"
      data-testid="note-title"
      title={t.notetaker.renameNote}
      onClick={() => setDraft(note.title)}
      className="-mx-1 rounded-lg px-1 text-left text-lg font-semibold leading-snug hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
    >
      {note.title}
    </button>
  )
}
