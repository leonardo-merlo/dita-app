import { messageOf } from '@shared/text'
import { useState, type JSX } from 'react'
import type { NoteDetail } from '@shared/notes'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { useT } from '@renderer/i18n/preferences'

interface NoteSummaryProps {
  note: NoteDetail
  testIdPrefix: string
  onUpdated: (note: NoteDetail) => void
}

/** Shows the saved summary, or the button that asks the AI for one; nothing is generated until it is clicked. */
export function NoteSummary({ note, testIdPrefix, onUpdated }: NoteSummaryProps): JSX.Element {
  const t = useT()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generate = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      onUpdated(await window.transcriptor.notes.summarize(note.id))
    } catch (summaryError) {
      setError(t.notetaker.couldNotSummarize(messageOf(summaryError)))
    } finally {
      setBusy(false)
    }
  }

  const button = (
    <Button
      variant={note.summary ? 'secondary' : 'primary'}
      data-testid={`${testIdPrefix}-generate-summary`}
      disabled={busy || note.segments.length === 0}
      onClick={() => void generate()}
    >
      {busy ? t.notetaker.generating : note.summary ? t.notetaker.updateSummary : t.notetaker.generateSummary}
    </Button>
  )

  return (
    <div className="flex flex-col gap-4">
      {error && <ErrorBanner message={error} />}
      {note.summary ? (
        <>
          <p data-testid={`${testIdPrefix}-summary`} className="whitespace-pre-wrap text-sm leading-relaxed">
            {note.summary.summary}
          </p>
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{t.notetaker.actionItems}</h3>
            {note.summary.actionItems.length === 0 ? (
              <p className="text-sm text-muted">{t.notetaker.noActionItems}</p>
            ) : (
              <ul className="flex list-disc flex-col gap-1 pl-5 text-sm leading-relaxed">
                {note.summary.actionItems.map((item, index) => (
                  <li key={index} data-testid={`${testIdPrefix}-action-item`}>
                    {item}
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>{button}</div>
        </>
      ) : (
        <div className="flex flex-col items-start gap-2">
          {button}
          <p className="text-xs text-muted">{t.notetaker.summaryHint}</p>
        </div>
      )}
    </div>
  )
}
