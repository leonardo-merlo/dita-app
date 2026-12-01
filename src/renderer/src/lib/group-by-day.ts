import { LOCALES, type Language } from '@shared/language'
import type { DictationRecord } from '@shared/types'

export interface DayGroup<T = DictationRecord> {
  label: string
  records: T[]
}

function dayKey(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
}

export interface DayLabels {
  today: string
  yesterday: string
}

const ENGLISH_LABELS: DayLabels = { today: 'Today', yesterday: 'Yesterday' }

function labelFor(date: Date, now: Date, labels: DayLabels, language: Language): string {
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (dayKey(date) === dayKey(now)) return labels.today
  if (dayKey(date) === dayKey(yesterday)) return labels.yesterday
  return date.toLocaleDateString(LOCALES[language], { weekday: 'short', month: 'short', day: 'numeric' })
}

export function groupByDay<T extends { createdAt: string }>(
  records: T[],
  now: Date,
  labels: DayLabels = ENGLISH_LABELS,
  language: Language = 'en'
): Array<DayGroup<T>> {
  const groups = new Map<string, DayGroup<T>>()
  for (const record of records) {
    const date = new Date(record.createdAt)
    const key = dayKey(date)
    const group = groups.get(key) ?? { label: labelFor(date, now, labels, language), records: [] }
    group.records.push(record)
    groups.set(key, group)
  }
  return [...groups.values()]
}
