import type { JSX, ReactNode } from 'react'
import type { CoachReviewDetail } from '@shared/types'
import { compareStats } from '@renderer/lib/format-coach'
import { usePreferences } from '@renderer/i18n/preferences'

function Heading({ children }: { children: ReactNode }): JSX.Element {
  return <h3 className="pt-2 text-xs font-bold uppercase tracking-wider text-foreground">{children}</h3>
}

export function ReviewPanel({ detail }: { detail: CoachReviewDetail }): JSX.Element {
  const { t, language } = usePreferences()
  const { review, previousStats } = detail
  return (
    <div className="flex flex-col gap-5 px-5 py-4 text-sm">
      <p data-testid="coach-summary" className="leading-relaxed">{review.summary}</p>
      {review.progress && (
        <p data-testid="coach-progress" className="text-muted">
          {review.progress}
        </p>
      )}
      {previousStats && (
        <div className="flex flex-col gap-1">
          <Heading>{t.coach.vsPrevious}</Heading>
          {compareStats(previousStats, review.stats, language).map((item) => (
            <div key={item.label} className="flex justify-between gap-4">
              <span>{item.label}</span>
              <span className="tabular-nums">{item.value}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex flex-col gap-2">
        <Heading>{t.coach.suggestions}</Heading>
        {review.suggestions.map((suggestion, index) => (
          <div key={index} data-testid="coach-suggestion" className="flex flex-col gap-1 rounded-xl border border-border bg-background/40 px-4 py-3">
            <span>
              <span className="text-muted">{t.coach.youSaid}</span> “{suggestion.youSaid}”
            </span>
            <span>
              <span className="font-medium text-accent">{t.coach.try}</span> “{suggestion.tryInstead}”
            </span>
            <span className="text-xs text-muted">{suggestion.why}</span>
          </div>
        ))}
      </div>
      {review.alternatives.length > 0 && (
        <div className="flex flex-col gap-1">
          <Heading>{t.coach.alternatives}</Heading>
          {review.alternatives.map((alternative, index) => (
            <div key={`${index}-${alternative.expression}`} data-testid="coach-alternative">
              <span className="font-medium">{alternative.expression}</span> → {alternative.options.join(' · ')}
            </div>
          ))}
        </div>
      )}
      {review.tips.length > 0 && (
        <div className="flex flex-col gap-1">
          <Heading>{t.coach.tips}</Heading>
          <ul className="list-disc pl-5">
            {review.tips.map((tip, index) => (
              <li key={`${index}-${tip}`} data-testid="coach-tip">
                {tip}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
