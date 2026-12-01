import type { Insights, InsightsPeriod, InsightsRequest } from '@shared/types'
import type { Db } from '../storage/database'
import { countImported, readTextRows, readUsageRows } from './insights-rows'
import { computeSpeechPatterns } from './speech-patterns'
import { computeHeatmap, computePeak, computeStreaks, computeTotals } from './usage-stats'

const DAY_MS = 86_400_000

export const PERIOD_DAYS: Record<Exclude<InsightsPeriod, 'all'>, number> = { '7d': 7, '30d': 30, '12m': 365 }

export function periodWindow(period: InsightsPeriod, now: Date): { start: string | null; previousStart: string | null } {
  if (period === 'all') return { start: null, previousStart: null }
  const length = PERIOD_DAYS[period] * DAY_MS
  return {
    start: new Date(now.getTime() - length).toISOString(),
    previousStart: new Date(now.getTime() - 2 * length).toISOString()
  }
}

export function computeInsights(db: Db, request: InsightsRequest): Insights {
  const now = new Date(request.now)
  const endExclusive = new Date(now.getTime() + 1).toISOString()
  const { start, previousStart } = periodWindow(request.period, now)
  const pastRows = readUsageRows(db).filter((row) => row.createdAt < endExclusive)
  const periodRows = start === null ? pastRows : pastRows.filter((row) => row.createdAt >= start)
  const current = readTextRows(db, start, endExclusive)
  const previous = start === null || previousStart === null ? null : readTextRows(db, previousStart, start)
  const { peak, wordsByHour } = computePeak(periodRows)
  return {
    period: request.period,
    totals: computeTotals(periodRows, request.typingWpm),
    streaks: computeStreaks(pastRows, now),
    heatmap: computeHeatmap(pastRows, now),
    peak,
    wordsByHour,
    patterns: computeSpeechPatterns(current, previous, request.fillerWords),
    importedCount: countImported(db)
  }
}
