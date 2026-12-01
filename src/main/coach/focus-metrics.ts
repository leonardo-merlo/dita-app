import type { FocusDay, FocusKind } from '@shared/types'
import { computeSentences } from '../insights/speech-patterns'
import { countKeySequence, tokenizeWords } from '../insights/tokenize'
import { localDayKey } from '../insights/usage-stats'
import type { DatedText } from './coach-rows'

export interface FocusMetric {
  kind: FocusKind
  expression: string | null
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

export function expressionKeys(expression: string): string[] {
  return tokenizeWords(expression).map((token) => token.key)
}

export function measureFocus(metric: FocusMetric, texts: string[]): number | null {
  if (metric.kind === 'expression') {
    const target = expressionKeys(metric.expression ?? '')
    if (target.length === 0) return null
    let words = 0
    let count = 0
    for (const text of texts) {
      const keys = tokenizeWords(text).map((token) => token.key)
      words += keys.length
      count += countKeySequence(keys, target)
    }
    return words === 0 ? null : round1((count * 100) / words)
  }
  const sentences = computeSentences(texts.map((text) => ({ rawText: text, finalText: text })))
  if (sentences === null) return null
  return metric.kind === 'averageSentence' ? sentences.averageWords : sentences.longPercent
}

export function textsBetween(rows: DatedText[], fromIso: string, toIso: string): string[] {
  return rows.filter((row) => row.createdAt >= fromIso && row.createdAt < toIso).map((row) => row.rawText)
}

export function dailyValues(metric: FocusMetric, rows: DatedText[], startIso: string, endIso: string, now: Date): FocusDay[] {
  const byDay = new Map<string, string[]>()
  for (const row of rows) {
    if (row.createdAt < startIso || row.createdAt >= endIso) continue
    const key = localDayKey(new Date(row.createdAt))
    byDay.set(key, [...(byDay.get(key) ?? []), row.rawText])
  }
  const today = localDayKey(now)
  const last = new Date(new Date(endIso).getTime() - 1)
  const cursor = new Date(startIso)
  cursor.setHours(0, 0, 0, 0)
  const days: FocusDay[] = []
  while (cursor <= last) {
    const date = localDayKey(cursor)
    const future = date > today
    days.push({ date, value: future ? null : measureFocus(metric, byDay.get(date) ?? []), future })
    cursor.setDate(cursor.getDate() + 1)
  }
  return days
}
