import type { JSX } from 'react'
import type { ScorePoint } from '@shared/types'
import { dayLabel } from '@renderer/lib/format-practice'
import { usePreferences } from '@renderer/i18n/preferences'

const WIDTH = 320
const HEIGHT = 120
const LEFT = 28
const RIGHT = 8
const TOP = 8
const BOTTOM = 20
const Y_TICKS = [0, 50, 100]

function xOf(index: number, count: number): number {
  return LEFT + (index * (WIDTH - LEFT - RIGHT)) / Math.max(1, count - 1)
}

function yOf(score: number): number {
  return TOP + ((100 - score) * (HEIGHT - TOP - BOTTOM)) / 100
}

export function ScoreChart({ points }: { points: ScorePoint[] }): JSX.Element {
  const { t, language } = usePreferences()
  const path = points.map((point, index) => `${xOf(index, points.length)},${yOf(point.score)}`).join(' ')
  const first = points[0]
  const last = points[points.length - 1]
  return (
    <svg data-testid="practice-score-chart" role="img" aria-label={t.practice.scoreEvolution} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="h-auto w-full max-w-md">
      {Y_TICKS.map((tick) => (
        <g key={tick}>
          <line x1={LEFT} x2={WIDTH - RIGHT} y1={yOf(tick)} y2={yOf(tick)} className="stroke-border" strokeWidth={1} />
          <text x={LEFT - 6} y={yOf(tick)} textAnchor="end" dominantBaseline="middle" className="fill-muted text-[9px] tabular-nums">
            {tick}
          </text>
        </g>
      ))}
      <polyline points={path} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      {points.map((point, index) => (
        <circle key={point.day} data-testid="practice-score-chart-point" cx={xOf(index, points.length)} cy={yOf(point.score)} r={2.5} className="fill-accent">
          <title>{`${dayLabel(point.day, language)} · ${point.score}`}</title>
        </circle>
      ))}
      {first && (
        <text x={LEFT} y={HEIGHT - 4} textAnchor="start" className="fill-muted text-[9px] tabular-nums">
          {dayLabel(first.day, language)}
        </text>
      )}
      {last && last !== first && (
        <text x={WIDTH - RIGHT} y={HEIGHT - 4} textAnchor="end" className="fill-muted text-[9px] tabular-nums">
          {dayLabel(last.day, language)}
        </text>
      )}
    </svg>
  )
}
