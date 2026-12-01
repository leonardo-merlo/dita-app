import type { JSX } from 'react'
import type { FocusDay } from '@shared/types'
import { cn } from '@renderer/lib/cn'
import { formatDayLabel, localDateKey } from '@renderer/lib/format-coach'
import { usePreferences } from '@renderer/i18n/preferences'

export function FocusBars({ days }: { days: FocusDay[] }): JSX.Element {
  const { t, language } = usePreferences()
  const max = Math.max(1, ...days.map((day) => day.value ?? 0))
  const today = localDateKey(new Date())
  return (
    <div role="img" aria-label={t.coach.valuePerDay} className="flex h-24 items-end gap-1">
      {days.map((day) => (
        <div key={day.date} className="flex h-full flex-1 flex-col items-center gap-1">
          <div className="flex w-full flex-1 items-end">
            <div
              title={`${formatDayLabel(day.date, language)} · ${day.value === null ? t.coach.noWords : day.value.toFixed(1)}`}
              className={cn('w-full rounded-t-md', day.value === null ? 'bg-border' : day.date === today ? 'bg-accent' : 'bg-accent/45')}
              style={{ height: `${day.value === null ? 2 : Math.max(4, (day.value / max) * 100)}%` }}
            />
          </div>
          <span className={cn('text-[10px]', day.date === today ? 'font-medium text-foreground' : 'text-muted')}>{formatDayLabel(day.date, language)}</span>
        </div>
      ))}
    </div>
  )
}
