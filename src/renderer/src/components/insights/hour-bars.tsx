import type { JSX } from 'react'
import { useT } from '@renderer/i18n/preferences'

export function HourBars({ wordsByHour }: { wordsByHour: number[] }): JSX.Element {
  const t = useT()
  const max = Math.max(1, ...wordsByHour)
  return (
    <div className="flex flex-col gap-1">
      <div role="img" aria-label={t.insights.wordsPerHour} className="flex h-20 items-end gap-1">
        {wordsByHour.map((words, hour) => (
          <div key={hour} title={t.insights.hourTitle(`${String(hour).padStart(2, '0')}:00`, words)} className="flex-1 rounded-t-md bg-gradient-to-t from-accent/40 to-accent" style={{ height: `${Math.max(2, (words / max) * 100)}%` }} />
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-muted">
        <span>00</span>
        <span>06</span>
        <span>12</span>
        <span>18</span>
        <span>23</span>
      </div>
    </div>
  )
}
