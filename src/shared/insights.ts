import { normalizeKey } from './normalize'
import type { InsightsPeriod } from './types'

export const INSIGHTS_PERIOD_LABELS: Record<InsightsPeriod, string> = {
  '7d': '7 days',
  '30d': '30 days',
  '12m': '12 months',
  all: 'All time'
}

export const INSIGHTS_PERIODS = Object.keys(INSIGHTS_PERIOD_LABELS) as InsightsPeriod[]

export const DEFAULT_FILLER_WORDS: readonly string[] = [
  'tipo',
  'né',
  'então',
  'aí',
  'basicamente',
  'na verdade',
  'assim',
  'sabe',
  'enfim',
  'meio que'
]

export const MAX_FILLER_WORDS = 50
export const MAX_FILLER_LENGTH = 40
export const DEFAULT_TYPING_WPM = 40
export const MIN_TYPING_WPM = 10
export const MAX_TYPING_WPM = 200

const LETTER = /\p{L}/u

export function isInsightsPeriod(value: unknown): value is InsightsPeriod {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(INSIGHTS_PERIOD_LABELS, value)
}

export function fillerWordError(word: string, list: readonly string[]): string | null {
  const trimmed = word.trim()
  if (trimmed === '') return 'Enter a word or phrase'
  if (trimmed.length > MAX_FILLER_LENGTH) return `Use at most ${MAX_FILLER_LENGTH} characters`
  if (!LETTER.test(trimmed)) return 'Use at least one letter'
  const key = normalizeKey(trimmed)
  if (list.some((item) => normalizeKey(item) === key)) return 'Already in the list'
  if (list.length >= MAX_FILLER_WORDS) return `The list is full (${MAX_FILLER_WORDS} words)`
  return null
}

export function isValidFillerList(value: unknown): value is string[] {
  if (!Array.isArray(value) || value.length > MAX_FILLER_WORDS) return false
  const accepted: string[] = []
  for (const item of value) {
    if (typeof item !== 'string' || item !== item.trim() || fillerWordError(item, accepted) !== null) return false
    accepted.push(item)
  }
  return true
}

export function isValidTypingWpm(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_TYPING_WPM && value <= MAX_TYPING_WPM
}
