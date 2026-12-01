import { messageOf } from '@shared/text'
import { useEffect, useRef, useState, type JSX } from 'react'
import type { DictationRecord } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { playAudio } from '@renderer/lib/audio-player'
import { formatDuration } from '@renderer/lib/format-duration'
import { usePreferences } from '@renderer/i18n/preferences'
import { LOCALES, type Language } from '@shared/language'

interface HistoryRowProps {
  record: DictationRecord
  onRetry: (id: number) => Promise<void>
  onRemove: (id: number) => Promise<void>
  onError: (message: string) => void
}

function formatTime(iso: string, language: Language): string {
  return new Date(iso).toLocaleTimeString(LOCALES[language], { hour: 'numeric', minute: '2-digit' }).replace(' ', '').toLowerCase()
}

export function HistoryRow({ record, onRetry, onRemove, onError }: HistoryRowProps): JSX.Element {
  const { t, language } = usePreferences()
  const [busy, setBusy] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [copied, setCopied] = useState(false)
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isDone = record.status === 'done'
  const text = record.finalText ?? record.rawText ?? ''

  useEffect(
    () => () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
    },
    []
  )

  const retry = async (): Promise<void> => {
    setBusy(true)
    try {
      await onRetry(record.id)
    } catch (retryError) {
      onError(messageOf(retryError))
    } finally {
      setBusy(false)
    }
  }

  const play = async (): Promise<void> => {
    try {
      await playAudio(record.id)
    } catch (playError) {
      onError(messageOf(playError))
    }
  }

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (copiedTimer.current) clearTimeout(copiedTimer.current)
      copiedTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch (copyError) {
      onError(t.common.couldNotCopy(messageOf(copyError)))
    }
  }

  const remove = async (): Promise<void> => {
    try {
      await onRemove(record.id)
    } catch (removeError) {
      onError(t.common.couldNotDelete(messageOf(removeError)))
      setConfirmingDelete(false)
    }
  }

  return (
    <div data-testid="history-row" className="group flex gap-6 border-b border-border px-5 py-4 transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <span className="w-16 shrink-0 pt-0.5 text-xs text-muted">{formatTime(record.createdAt, language)}</span>
      <div className="min-w-0 flex-1 text-sm leading-relaxed">
        {isDone ? (
          <p data-testid="history-text" className="whitespace-pre-wrap">{text}</p>
        ) : (
          <button
            type="button"
            data-testid="history-retry"
            disabled={busy}
            onClick={() => void retry()}
            className="text-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          >
            {busy ? t.dictation.retrying : (
              <>
                <span className="text-accent underline">{t.dictation.retry}</span>
                {t.dictation.retryRest(formatDuration(record.durationMs))}
              </>
            )}
          </button>
        )}
      </div>
      <div
        className={
          confirmingDelete
            ? '-my-1.5 flex shrink-0 items-start gap-1'
            : '-my-1.5 flex shrink-0 items-start gap-1 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100'
        }
      >
        {confirmingDelete ? (
          <>
            <span className="self-center pr-1 text-xs text-muted">{t.common.deleteQuestion}</span>
            <Button variant="ghost" aria-label={t.common.confirmDelete} data-testid="history-delete-confirm" onClick={() => void remove()}>
              {t.common.delete}
            </Button>
            <Button variant="ghost" aria-label={t.common.cancelDelete} onClick={() => setConfirmingDelete(false)}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            {record.audioPath && (
              <Button variant="ghost" aria-label={t.dictation.playAudio} onClick={() => void play()}>
                ▶
              </Button>
            )}
            {isDone && (
              <Button variant="ghost" aria-label={t.dictation.copyText} onClick={() => void copy()}>
                {copied ? t.common.copied : t.common.copy}
              </Button>
            )}
            <Button variant="ghost" aria-label={t.dictation.deleteDictation} onClick={() => setConfirmingDelete(true)}>
              ✕
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
