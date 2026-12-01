import { MAX_CRITERION_SCORE } from '@shared/practice'
import type { CriterionScore, PracticeFeedback, PracticeFix } from '@shared/types'
import { INVALID_ANSWER_MESSAGE } from '../coach/coach-validation'
import { countKeySequence, tokenizeWords } from '../insights/tokenize'
import { clipTextOf, isObject, listOf, notNull, textOf, type JsonObject } from './answer-fields'
import { parseDirection } from './practice-direction'

export class InvalidPracticeAnswerError extends Error {
  constructor() {
    super(INVALID_ANSWER_MESSAGE)
    this.name = 'InvalidPracticeAnswerError'
  }
}

const MAX_STRENGTHS = 3
const MAX_FIXES = 3
const MIN_QUOTE_WORDS = 3

function keysOf(text: string): string[] {
  return tokenizeWords(text).map((token) => token.key)
}

function criterionOf(value: unknown): CriterionScore {
  if (!isObject(value)) throw new InvalidPracticeAnswerError()
  const score = value['score']
  const reason = clipTextOf(value['reason'], 300)
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 0 || score > MAX_CRITERION_SCORE || reason === null) {
    throw new InvalidPracticeAnswerError()
  }
  return { score, reason }
}

function fixOf(value: unknown, answerKeys: string[]): PracticeFix | null {
  if (!isObject(value)) return null
  const youSaid = textOf(value['youSaid'], 400)
  const tryInstead = clipTextOf(value['tryInstead'], 400)
  const why = clipTextOf(value['why'], 300)
  if (youSaid === null || tryInstead === null || why === null) return null
  const quote = keysOf(youSaid)
  return quote.length >= MIN_QUOTE_WORDS && countKeySequence(answerKeys, quote) > 0 ? { youSaid, tryInstead, why } : null
}

// The model sometimes puts "timing" next to "direction" instead of inside it.
function directionSource(raw: JsonObject): unknown {
  const direction = raw['direction']
  if (!isObject(direction) || direction['timing'] !== undefined || raw['timing'] === undefined) return direction
  return { ...direction, timing: raw['timing'] }
}

export function parsePracticeAnswer(raw: unknown, answer: string, hasPrevious: boolean, targetSeconds: number | null): PracticeFeedback {
  if (!isObject(raw) || !isObject(raw['criteria'])) throw new InvalidPracticeAnswerError()
  const source = raw['criteria']
  const summary = clipTextOf(raw['summary'], 400)
  const rewrite = clipTextOf(raw['rewrite'], 3_000)
  if (summary === null || rewrite === null) throw new InvalidPracticeAnswerError()
  const criteria = {
    clarity: criterionOf(source['clarity']),
    persuasion: criterionOf(source['persuasion']),
    wording: criterionOf(source['wording']),
    relevance: criterionOf(source['relevance']),
    delivery: criterionOf(source['delivery'])
  }
  const strengths = listOf(raw['strengths'])
    .map((item) => clipTextOf(item, 300))
    .filter(notNull)
    .slice(0, MAX_STRENGTHS)
  if (strengths.length === 0) throw new InvalidPracticeAnswerError()
  const answerKeys = keysOf(answer)
  return {
    summary,
    criteria,
    strengths,
    fixes: listOf(raw['fixes'])
      .map((item) => fixOf(item, answerKeys))
      .filter(notNull)
      .slice(0, MAX_FIXES),
    rewrite,
    progress: hasPrevious ? clipTextOf(raw['progress'], 400) : null,
    direction: parseDirection(directionSource(raw), targetSeconds)
  }
}
