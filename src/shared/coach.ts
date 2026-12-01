import type { FocusKind } from './types'

export const REVIEW_WINDOW_DAYS = 7
export const FOCUS_DAYS = 7
export const DEFAULT_TARGET_PERCENT = 25
export const MIN_TARGET_PERCENT = 1
export const MAX_TARGET_PERCENT = 90
export const DEFAULT_COACH_MODEL = 'openai/gpt-oss-120b'
export const FOCUS_KINDS: readonly FocusKind[] = ['expression', 'averageSentence', 'longSentences']

export function isValidTargetPercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_TARGET_PERCENT && value <= MAX_TARGET_PERCENT
}

export function isFocusKind(value: unknown): value is FocusKind {
  return typeof value === 'string' && (FOCUS_KINDS as readonly string[]).includes(value)
}

export function targetValueOf(baseline: number, targetPercent: number | null): number | null {
  return targetPercent === null ? null : Math.round((baseline * (100 - targetPercent)) / 10) / 10
}
