import type { JSX } from 'react'
import type { FocusProgress } from '@shared/types'
import { focusMetricLabel, focusResult, formatFocusValue } from '@renderer/lib/format-coach'
import { usePreferences } from '@renderer/i18n/preferences'
import { FocusBars } from './focus-bars'
import { TargetControl } from './target-control'

interface FocusCardProps {
  progress: FocusProgress
  onTargetChange: (targetPercent: number | null) => void
}

export function FocusCard({ progress, onTargetChange }: FocusCardProps): JSX.Element {
  const { t, language } = usePreferences()
  const { focus, targetValue, current, days, dayNumber } = progress
  const active = focus.status === 'active'
  const result = focusResult(progress, language)
  return (
    <div className="flex flex-col gap-4 px-5 py-4 text-sm">
      <div className="flex items-baseline justify-between gap-4">
        <span data-testid="coach-focus-title" className="text-base font-semibold">
          {focus.title}
        </span>
        {active && (
          <span data-testid="coach-focus-day" className="rounded-full bg-accent/15 px-2.5 py-0.5 text-xs font-semibold text-accent">
            {t.coach.dayOf(dayNumber)}
          </span>
        )}
      </div>
      <p className="text-muted">{focusMetricLabel(focus.kind, focus.expression, language)}</p>
      <div className="flex flex-wrap gap-6">
        <span>
          <span className="text-muted">{t.coach.baseline}:</span> {formatFocusValue(focus.kind, focus.baseline, language)}
        </span>
        <span>
          <span className="text-muted">{t.coach.target}:</span> {targetValue === null ? t.coach.noTarget : formatFocusValue(focus.kind, targetValue, language)}
        </span>
        <span data-testid="coach-focus-current">
          {active ? t.coach.soFar : t.coach.final}: {formatFocusValue(focus.kind, current, language)}
        </span>
      </div>
      {active && <TargetControl key={focus.id} value={focus.targetPercent} onChange={onTargetChange} testId="coach-focus-target" />}
      <FocusBars days={days} />
      {result && (
        <p data-testid="coach-focus-result" className="font-medium">
          {result}
        </p>
      )}
    </div>
  )
}
