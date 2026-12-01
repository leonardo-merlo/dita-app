import { isFocusKind } from '@shared/coach'
import type { CoachAlternative, CoachAnswer, CoachSuggestion, FocusOptionDraft } from '@shared/types'
import { countKeySequence, tokenizeWords } from '../insights/tokenize'
import { clipTextOf } from '../practice/answer-fields'

export const INVALID_ANSWER_MESSAGE = 'The coach returned an invalid answer. Try again.'

export class InvalidCoachAnswerError extends Error {
  constructor() {
    super(INVALID_ANSWER_MESSAGE)
    this.name = 'InvalidCoachAnswerError'
  }
}

const MAX_SUGGESTIONS = 5
const MAX_ALTERNATIVES = 6
const MAX_TIPS = 4
export const MAX_FOCUS_OPTIONS = 3
const MIN_QUOTE_WORDS = 3
const MAX_EXPRESSION_WORDS = 5

type JsonObject = Record<string, unknown>

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textOf(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function keysOf(text: string): string[] {
  return tokenizeWords(text).map((token) => token.key)
}

function suggestionOf(value: unknown, sampleKeys: string[][]): CoachSuggestion | null {
  if (!isObject(value)) return null
  const youSaid = textOf(value['youSaid'], 400)
  const tryInstead = clipTextOf(value['tryInstead'], 400)
  const why = clipTextOf(value['why'], 400)
  if (youSaid === null || tryInstead === null || why === null) return null
  const quote = keysOf(youSaid)
  const real = quote.length >= MIN_QUOTE_WORDS && sampleKeys.some((keys) => countKeySequence(keys, quote) > 0)
  return real ? { youSaid, tryInstead, why } : null
}

function alternativeOf(value: unknown): CoachAlternative | null {
  if (!isObject(value)) return null
  const expression = textOf(value['expression'], 80)
  const options = listOf(value['options'])
    .map((option) => textOf(option, 80))
    .filter((option): option is string => option !== null)
    .slice(0, 3)
  return expression === null || options.length < 2 ? null : { expression, options }
}

function focusOf(value: unknown): FocusOptionDraft | null {
  if (!isObject(value)) return null
  const kind = value['kind']
  const title = clipTextOf(value['title'], 80)
  const why = clipTextOf(value['why'], 300)
  if (!isFocusKind(kind) || title === null || why === null) return null
  if (kind !== 'expression') return { kind, expression: null, title, why }
  const expression = textOf(value['expression'], 80)
  if (expression === null) return null
  const words = keysOf(expression).length
  return words >= 1 && words <= MAX_EXPRESSION_WORDS ? { kind, expression, title, why } : null
}

function notNull<T>(value: T | null): value is T {
  return value !== null
}

export function parseCoachAnswer(raw: unknown, sample: string[]): CoachAnswer {
  if (!isObject(raw)) throw new InvalidCoachAnswerError()
  const summary = clipTextOf(raw['summary'], 600)
  if (summary === null) throw new InvalidCoachAnswerError()
  const sampleKeys = sample.map(keysOf)
  const suggestions = listOf(raw['suggestions'])
    .map((item) => suggestionOf(item, sampleKeys))
    .filter(notNull)
    .slice(0, MAX_SUGGESTIONS)
  if (suggestions.length === 0) throw new InvalidCoachAnswerError()
  const seen = new Set<string>()
  const focusOptions = listOf(raw['focusOptions'])
    .map(focusOf)
    .filter(notNull)
    .filter((option) => {
      const id = `${option.kind}:${keysOf(option.expression ?? '').join(' ')}`
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  return {
    summary,
    progress: clipTextOf(raw['progress'], 400),
    suggestions,
    alternatives: listOf(raw['alternatives']).map(alternativeOf).filter(notNull).slice(0, MAX_ALTERNATIVES),
    tips: listOf(raw['tips'])
      .map((tip) => clipTextOf(tip, 300))
      .filter(notNull)
      .slice(0, MAX_TIPS),
    focusOptions
  }
}
