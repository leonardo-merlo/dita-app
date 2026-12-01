import type { JSX } from 'react'
import type { HeatmapDay, HeatmapLevel } from '@shared/types'
import { cn } from '@renderer/lib/cn'
import { heatmapMonthLabels } from '@renderer/lib/heatmap-months'
import { usePreferences } from '@renderer/i18n/preferences'

const LEVEL_CLASS: Record<HeatmapLevel, string> = {
  0: 'bg-surface-raised',
  1: 'bg-accent/25',
  2: 'bg-accent/50',
  3: 'bg-accent/75',
  4: 'bg-accent'
}

export function ActivityHeatmap({ days }: { days: HeatmapDay[] }): JSX.Element {
  const { t, language } = usePreferences()
  return (
    <div data-testid="insights-heatmap" className="overflow-x-auto p-5">
      <div aria-hidden="true" className="mb-1 grid w-max grid-cols-[repeat(53,10px)] gap-x-[3px] text-[10px] text-muted">
        {heatmapMonthLabels(days, language).map((month) => (
          <span key={month.column} data-testid="heatmap-month" className="whitespace-nowrap" style={{ gridColumnStart: month.column + 1 }}>
            {month.label}
          </span>
        ))}
      </div>
      <div role="img" aria-label={t.insights.activityLabel} className="grid w-max grid-flow-col grid-rows-7 gap-[3px]">
        {days.map((day) => (
          <div
            key={day.date}
            data-testid="heatmap-day"
            title={day.future ? undefined : t.insights.dayTitle(day.date, day.words)}
            className={cn('h-2.5 w-2.5 rounded-sm', day.future ? 'bg-transparent' : LEVEL_CLASS[day.level])}
          />
        ))}
      </div>
    </div>
  )
}
