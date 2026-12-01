import { messageOf } from '@shared/text'
import { useEffect, useState, type JSX } from 'react'
import type { NotetakerState } from '@shared/notes'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { CopyButton } from '@renderer/components/notetaker/copy-button'
import { NoteSummary } from '@renderer/components/notetaker/note-summary'
import { SegmentList } from '@renderer/components/notetaker/segment-list'
import { useNote } from '@renderer/components/notetaker/use-note'
import { Button } from '@renderer/components/ui/button'
import { useT } from '@renderer/i18n/preferences'
import { cn } from '@renderer/lib/cn'
import { formatElapsed } from '@renderer/lib/format-elapsed'
import { noteAsText, transcriptAsText } from '@renderer/lib/format-note'

type Tab = 'transcript' | 'summary'

const TICK_MS = 500

function useElapsed(state: NotetakerState | null): number {
  const [now, setNow] = useState(() => Date.now())
  const running = state?.runningSince ?? null
  useEffect(() => {
    if (running === null) return undefined
    const timer = setInterval(() => setNow(Date.now()), TICK_MS)
    return () => clearInterval(timer)
  }, [running])
  if (!state) return 0
  return running === null ? state.elapsedMs : state.elapsedMs + Math.max(0, now - running)
}

interface TabButtonProps {
  active: boolean
  label: string
  testId: string
  onClick: () => void
}

function TabButton({ active, label, testId, onClick }: TabButtonProps): JSX.Element {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-testid={testId}
      onClick={onClick}
      className={cn(
        'flex-1 border-b-2 pb-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        active ? 'border-accent text-foreground' : 'border-transparent text-muted hover:text-foreground'
      )}
    >
      {label}
    </button>
  )
}

export function NotetakerApp(): JSX.Element {
  const t = useT()
  const [state, setState] = useState<NotetakerState | null>(null)
  const [tab, setTab] = useState<Tab>('transcript')
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useNote(state?.noteId ?? null)
  const elapsed = useElapsed(state)

  useEffect(() => {
    document.title = `Dita ${t.notetaker.title}`
  }, [t])

  useEffect(() => {
    void window.transcriptor.notetaker
      .state()
      .then(setState)
      .catch(() => undefined)
    return window.transcriptor.notetaker.onState(setState)
  }, [])

  const run = async (action: () => Promise<NotetakerState>): Promise<void> => {
    setError(null)
    try {
      const next = await action()
      setState(next)
      if (next.error) setError(t.notetaker.couldNotStart(next.error))
    } catch (actionError) {
      setError(messageOf(actionError))
    }
  }

  const status = state?.status ?? 'idle'
  const live = status === 'starting' || status === 'recording' || status === 'paused' || status === 'finishing'
  const title = status === 'stopped' ? (note?.title ?? state?.title ?? t.notetaker.newNote) : t.notetaker.newNote
  const statusLabel = { idle: '', starting: t.notetaker.starting, recording: '', paused: t.notetaker.paused, finishing: t.notetaker.finishing, stopped: t.notetaker.finished }[status]
  const copyText = (): string =>
    note ? (tab === 'summary' ? noteAsText({ ...note, segments: [] }, t.notetaker) : transcriptAsText(note.segments, t.notetaker)) : ''

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <header className="flex flex-col gap-3 border-b border-border px-4 pb-0 pt-3">
        <div className="flex items-center justify-between gap-2">
          <Button variant="ghost" data-testid="notetaker-back" className="-ml-2" onClick={() => window.transcriptor.notetaker.back()}>
            ← {t.notetaker.back}
          </Button>
          <div className="flex items-center gap-2 text-sm">
            {status === 'recording' && <span aria-hidden="true" className="size-2 animate-pulse rounded-full bg-danger" />}
            {statusLabel && <span className="text-xs text-muted">{statusLabel}</span>}
            <span data-testid="notetaker-timer" className="font-mono tabular-nums">
              {formatElapsed(elapsed)}
            </span>
          </div>
        </div>
        <h1 data-testid="notetaker-title" className="truncate text-lg font-semibold leading-snug">
          {title}
        </h1>
        <div role="tablist" className="flex gap-4">
          <TabButton active={tab === 'transcript'} label={t.notetaker.transcript} testId="notetaker-tab-transcript" onClick={() => setTab('transcript')} />
          <TabButton active={tab === 'summary'} label={t.notetaker.summary} testId="notetaker-tab-summary" onClick={() => setTab('summary')} />
        </div>
      </header>
      <main className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {state?.systemAudio === 'unavailable' && live && (
          <p data-testid="notetaker-system-audio-unavailable" className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted">
            {t.notetaker.systemAudioUnavailable}
          </p>
        )}
        {status === 'stopped' && state?.autoStopped && (
          <p data-testid="notetaker-auto-stopped" className="rounded-xl border border-border bg-surface px-3 py-2 text-xs text-muted">
            {state.autoStopped === 'silence' ? t.notetaker.autoStoppedSilence : t.notetaker.autoStoppedLimit}
          </p>
        )}
        {error && <ErrorBanner message={error} />}
        {tab === 'transcript' ? (
          <SegmentList
            segments={note?.segments ?? []}
            testId="notetaker-segment"
            emptyText={live ? t.notetaker.listening : t.notetaker.noTranscript}
            followLatest={live}
          />
        ) : (
          note && <NoteSummary note={note} testIdPrefix="notetaker" onUpdated={setNote} />
        )}
      </main>
      <footer className="flex items-center gap-2 border-t border-border px-4 py-3">
        <CopyButton text={copyText} label={t.notetaker.copyNote} testId="notetaker-copy" onError={setError} />
        <div className="ml-auto flex gap-2">
          {status === 'recording' && (
            <Button data-testid="notetaker-pause" onClick={() => void run(() => window.transcriptor.notetaker.pause())}>
              {t.notetaker.pause}
            </Button>
          )}
          {status === 'paused' && (
            <Button data-testid="notetaker-resume" onClick={() => void run(() => window.transcriptor.notetaker.resume())}>
              {t.notetaker.resume}
            </Button>
          )}
          {(status === 'recording' || status === 'paused') && (
            <Button variant="primary" data-testid="notetaker-stop" onClick={() => void run(() => window.transcriptor.notetaker.stop())}>
              {t.notetaker.stop}
            </Button>
          )}
          {(status === 'stopped' || status === 'idle') && (
            <Button variant="primary" data-testid="notetaker-new" onClick={() => void run(() => window.transcriptor.notetaker.start())}>
              {t.notetaker.newNote}
            </Button>
          )}
        </div>
      </footer>
    </div>
  )
}
