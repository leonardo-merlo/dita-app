import type { JSX } from 'react'
import type { PracticeAttempt } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { formatReviewDate } from '@renderer/lib/format-coach'
import { attemptLabel } from '@renderer/lib/format-practice'
import { usePreferences } from '@renderer/i18n/preferences'
import { ConfirmDelete } from './confirm-delete'

interface AttemptListProps {
  attempts: PracticeAttempt[]
  onOpen: (id: number) => void
  onRescore: (id: number) => void
  onDelete: (id: number) => void
}

export function AttemptList({ attempts, onOpen, onRescore, onDelete }: AttemptListProps): JSX.Element {
  const { t, language } = usePreferences()
  return (
    <div className="flex flex-col">
      {attempts.map((attempt) => (
        <div key={attempt.id} data-testid="practice-attempt-row" className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-sm transition-colors last:border-b-0 hover:bg-surface-raised/40">
          <button type="button" data-testid="practice-attempt-open" className="flex min-w-0 flex-1 gap-3 text-left" onClick={() => onOpen(attempt.id)}>
            <span className="shrink-0 text-muted">{formatReviewDate(attempt.createdAt, language)}</span>
            <span className="truncate">{attemptLabel(attempt, language)}</span>
          </button>
          {attempt.status === 'failed' && (
            <Button variant="ghost" data-testid="practice-attempt-rescore" onClick={() => onRescore(attempt.id)}>
              {t.practice.scoreAgain}
            </Button>
          )}
          <ConfirmDelete label={t.practice.deleteAnswer} testId="practice-attempt-delete" onConfirm={() => onDelete(attempt.id)} />
        </div>
      ))}
    </div>
  )
}
