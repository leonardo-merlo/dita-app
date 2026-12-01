import { messageOf } from '@shared/text'
import { useCallback, useEffect, useState, type JSX } from 'react'
import { LOCALES } from '@shared/language'
import type { NoteListItem, NotetakerState } from '@shared/notes'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Button } from '@renderer/components/ui/button'
import { Card, EmptyState, SectionLabel } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { cn } from '@renderer/lib/cn'
import { formatElapsed } from '@renderer/lib/format-elapsed'
import { groupByDay } from '@renderer/lib/group-by-day'
import { AutoStopSettings } from './auto-stop-settings'
import { NotePanel } from './note-panel'

function isRunning(state: NotetakerState | null): boolean {
  return state !== null && (state.status === 'starting' || state.status === 'recording' || state.status === 'paused' || state.status === 'finishing')
}

export function NotetakerScreen(): JSX.Element {
  const { t, language } = usePreferences()
  const [notes, setNotes] = useState<NoteListItem[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [state, setState] = useState<NotetakerState | null>(null)
  const [error, setError] = useState<string | null>(null)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setNotes(await window.transcriptor.notes.list())
    } catch (listError) {
      setError(messageOf(listError))
    }
  }, [])

  useEffect(() => {
    void refresh()
    void window.transcriptor.notetaker
      .state()
      .then(setState)
      .catch(() => undefined)
    const stopChanged = window.transcriptor.notes.onChanged(() => void refresh())
    const stopState = window.transcriptor.notetaker.onState(setState)
    return () => {
      stopChanged()
      stopState()
    }
  }, [refresh])

  const start = async (): Promise<void> => {
    setError(null)
    try {
      const next = await window.transcriptor.notetaker.start()
      setState(next)
      if (next.error) setError(t.notetaker.couldNotStart(next.error))
    } catch (startError) {
      setError(t.notetaker.couldNotStart(messageOf(startError)))
    }
  }

  const running = isRunning(state)
  const recordingId = running ? (state?.noteId ?? null) : null
  const groups = groupByDay(notes, new Date(), t.dictation, language)

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <PageHeader title={t.notetaker.title} subtitle={t.notetaker.subtitle}>
        <Button variant="primary" data-testid="notetaker-start" onClick={() => void start()}>
          {running ? t.notetaker.open : t.notetaker.start}
        </Button>
      </PageHeader>
      <AutoStopSettings onError={setError} />
      {running && (
        <p data-testid="notetaker-active" className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-foreground">
          {t.notetaker.recordingNow}
        </p>
      )}
      {!running && state?.autoStopped && (
        <p data-testid="notetaker-auto-stopped" className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-muted">
          {state.autoStopped === 'silence' ? t.notetaker.autoStoppedSilence : t.notetaker.autoStoppedLimit}
        </p>
      )}
      {error && <ErrorBanner message={error} />}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="flex flex-col gap-6">
          {groups.length === 0 && <EmptyState>{t.notetaker.empty}</EmptyState>}
          {groups.map((group) => (
            <section key={group.label} className="flex flex-col gap-2">
              <SectionLabel>{group.label}</SectionLabel>
              <Card className="overflow-hidden">
                {group.records.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    data-testid="note-row"
                    aria-current={note.id === selectedId ? 'true' : undefined}
                    onClick={() => setSelectedId(note.id)}
                    className={cn(
                      'flex w-full items-baseline gap-4 border-b border-border px-5 py-3.5 text-left transition-colors last:border-b-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/60',
                      note.id === selectedId ? 'bg-surface-raised' : 'hover:bg-surface-raised/40'
                    )}
                  >
                    <span className="w-14 shrink-0 text-xs text-muted">
                      {new Date(note.createdAt).toLocaleTimeString(LOCALES[language], { hour: 'numeric', minute: '2-digit' })}
                    </span>
                    <span data-testid="note-row-title" className="min-w-0 flex-1 truncate text-sm font-medium">
                      {note.id === recordingId ? t.notetaker.newNote : note.title}
                    </span>
                    <span className="shrink-0 text-xs text-muted">{note.endedAt ? formatElapsed(note.durationMs) : '•'}</span>
                  </button>
                ))}
              </Card>
            </section>
          ))}
        </div>
        {selectedId === null ? (
          notes.length > 0 && <p className="px-1 py-6 text-center text-sm text-muted">{t.notetaker.selectNote}</p>
        ) : (
          <NotePanel key={selectedId} noteId={selectedId} recording={selectedId === recordingId} onDeleted={() => setSelectedId(null)} />
        )}
      </div>
    </div>
  )
}
