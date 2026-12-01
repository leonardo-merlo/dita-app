import type { HeatmapDay, HeatmapLevel, InsightsStreaks, InsightsTotals, PeakTime } from '@shared/types'

export interface UsageRow {
  createdAt: string
  durationMs: number
  wordCount: number
}

export const HEATMAP_WEEKS = 53

export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function weekdayIndex(date: Date): number {
  return (date.getDay() + 6) % 7
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days)
}

function startOfDay(date: Date): Date {
  return addDays(date, 0)
}

function startOfWeek(date: Date): Date {
  return addDays(date, -weekdayIndex(date))
}

export function computeTotals(rows: UsageRow[], typingWpm: number): InsightsTotals {
  const words = rows.reduce((sum, row) => sum + row.wordCount, 0)
  const minutes = rows.reduce((sum, row) => sum + row.durationMs, 0) / 60_000
  return {
    words,
    dictations: rows.length,
    minutes,
    wpm: minutes > 0 ? Math.round(words / minutes) : null,
    savedMinutes: Math.max(0, words / typingWpm - minutes)
  }
}

export function computePeak(rows: UsageRow[]): { peak: PeakTime | null; wordsByHour: number[] } {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0))
  const wordsByHour = new Array<number>(24).fill(0)
  for (const row of rows) {
    const date = new Date(row.createdAt)
    if (Number.isNaN(date.getTime())) continue
    const hour = date.getHours()
    const hours = grid[weekdayIndex(date)]
    if (hours) hours[hour] = (hours[hour] ?? 0) + row.wordCount
    wordsByHour[hour] = (wordsByHour[hour] ?? 0) + row.wordCount
  }
  let peak: PeakTime | null = null
  let best = 0
  for (let weekday = 0; weekday < 7; weekday++) {
    for (let hour = 0; hour < 24; hour++) {
      const words = grid[weekday]?.[hour] ?? 0
      if (words > best) {
        best = words
        peak = { weekday, hour }
      }
    }
  }
  return { peak, wordsByHour }
}

function levelOf(words: number, thresholds: number[]): HeatmapLevel {
  return (1 + thresholds.filter((threshold) => words > threshold).length) as HeatmapLevel
}

export function computeHeatmap(rows: UsageRow[], now: Date): HeatmapDay[] {
  const wordsByDay = new Map<string, number>()
  for (const row of rows) {
    const key = localDayKey(new Date(row.createdAt))
    wordsByDay.set(key, (wordsByDay.get(key) ?? 0) + row.wordCount)
  }
  const first = addDays(startOfWeek(now), -7 * (HEATMAP_WEEKS - 1))
  const today = localDayKey(now)
  const days = Array.from({ length: HEATMAP_WEEKS * 7 }, (_, index) => {
    const date = localDayKey(addDays(first, index))
    const future = date > today
    return { date, words: future ? 0 : (wordsByDay.get(date) ?? 0), future }
  })
  const active = days
    .filter((day) => !day.future && day.words > 0)
    .map((day) => day.words)
    .sort((a, b) => a - b)
  const thresholds = [1, 2, 3].map((quarter) => active[Math.floor(((active.length - 1) * quarter) / 4)] ?? 0)
  return days.map((day) => ({ ...day, level: day.future || day.words === 0 ? 0 : levelOf(day.words, thresholds) }))
}

function countBack(keys: Set<string>, current: Date, step: number): number {
  let cursor = keys.has(localDayKey(current)) ? current : addDays(current, -step)
  let count = 0
  while (keys.has(localDayKey(cursor))) {
    count += 1
    cursor = addDays(cursor, -step)
  }
  return count
}

export function computeStreaks(rows: UsageRow[], now: Date): InsightsStreaks {
  const days = new Set(rows.map((row) => localDayKey(new Date(row.createdAt))))
  const weeks = new Set(rows.map((row) => localDayKey(startOfWeek(new Date(row.createdAt)))))
  return { days: countBack(days, startOfDay(now), 1), weeks: countBack(weeks, startOfWeek(now), 7) }
}
