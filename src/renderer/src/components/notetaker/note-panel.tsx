import { messageOf } from '@shared/text'
import { useState, type JSX } from 'react'
import { LOCALES } from '@shared/language'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { ConfirmDelete } from '@renderer/components/practice/confirm-delete'
import { Card } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { formatElapsed } from '@renderer/lib/format-elapsed'
import { noteAsText } from '@renderer/lib/format-note'
import { CopyButton } from './copy-button'
import { NoteSummary } from './note-summary'
import { NoteTitle } from './note-title'
import { SegmentList } from './segment-list'
import { useNote } from './use-note'

interface NotePanelProps {
  noteId: number
  recording: boolean
  onDeleted: () => void
}

export function NotePanel({ noteId, recording, onDeleted }: NotePanelProps): JSX.Element {
  const { t, language } = usePreferences()
  const [note, setNote] = useNote(noteId)
  const [error, setError] = useState<string | null>(null)

  if (!note) return <Card className="px-5 py-8 text-center text-sm text-muted">{t.common.loading}</Card>

  const remove = async (): Promise<void> => {
    try {
      await window.transcriptor.notes.remove(note.id)
      onDeleted()
    } catch (removeError) {
      setError(t.common.couldNotDelete(messageOf(removeError)))
    }
  }

  const startedAt = new Date(note.createdAt).toLocaleString(LOCALES[language], { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <Card data-testid="note-panel" className="flex flex-col gap-5 px-5 py-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <NoteTitle note={note} onRenamed={setNote} onError={setError} />
          <p className="text-xs text-muted">
            {startedAt}
            {note.endedAt && ` · ${formatElapsed(note.durationMs)}`}
          </p>
        </div>
        <div className="flex shrink-0 gap-1">
          <CopyButton text={() => noteAsText(note, t.notetaker)} label={t.notetaker.copyNote} testId="note-copy" onError={setError} />
          {!recording && <ConfirmDelete label={t.notetaker.deleteNote} testId="note-delete" onConfirm={() => void remove()} />}
        </div>
      </div>
      {error && <ErrorBanner message={error} />}
      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{t.notetaker.summary}</h2>
        <NoteSummary note={note} testIdPrefix="note" onUpdated={setNote} />
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{t.notetaker.transcript}</h2>
        <SegmentList segments={note.segments} testId="note-segment" emptyText={recording ? t.notetaker.listening : t.notetaker.noTranscript} />
      </section>
    </Card>
  )
}
