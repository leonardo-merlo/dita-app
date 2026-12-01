import type { JSX } from 'react'
import type { PracticeAttempt } from '@shared/types'
import { cn } from '@renderer/lib/cn'
import { formatReviewDate } from '@renderer/lib/format-coach'
import { shortDate } from '@renderer/lib/format-practice'
import { usePreferences } from '@renderer/i18n/preferences'

const MAX_BARS = 20

export function AttemptBars({ attempts }: { attempts: PracticeAttempt[] }): JSX.Element {
  const { t, language } = usePreferences()
  const scored = attempts
    .filter((attempt) => attempt.score !== null)
    .slice(0, MAX_BARS)
    .reverse()
  return (
    <div role="img" aria-label={t.practice.scorePerAnswer} className="flex h-24 items-end gap-1">
      {scored.map((attempt, index) => (
        <div key={attempt.id} className="flex h-full flex-1 flex-col items-center gap-1">
          <div className="flex w-full flex-1 items-end">
            <div
              data-testid="practice-attempt-bar"
              title={`${formatReviewDate(attempt.createdAt, language)} · ${attempt.score ?? 0}`}
              className={cn('w-full rounded-t-md', index === scored.length - 1 ? 'bg-accent' : 'bg-accent/45')}
              style={{ height: `${Math.max(4, attempt.score ?? 0)}%` }}
            />
          </div>
          <span data-testid="practice-attempt-bar-label" className="text-center text-[10px] leading-tight tabular-nums text-muted">
            {attempt.score} · {shortDate(attempt.createdAt, language)}
          </span>
        </div>
      ))}
    </div>
  )
}
