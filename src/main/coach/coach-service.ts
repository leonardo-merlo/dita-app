import { FOCUS_DAYS, isValidTargetPercent, REVIEW_WINDOW_DAYS, targetValueOf } from '@shared/coach'
import type { CoachFocus, CoachReview, CoachReviewDetail, CoachStats, CoachView, FocusOption, FocusProgress, SpeechPatterns } from '@shared/types'
import { computeSpeechPatterns } from '../insights/speech-patterns'
import { tokenizeWords } from '../insights/tokenize'
import { localDayKey } from '../insights/usage-stats'
import { MissingApiKeyError } from '../transcription/transcriber'
import { buildCoachSystemPrompt, buildCoachUserMessage } from './coach-prompt'
import type { DatedText } from './coach-rows'
import { buildSample, hasEnoughData, sentenceCandidates } from './coach-sample'
import type { CoachStore } from './coach-store'
import { InvalidCoachAnswerError, MAX_FOCUS_OPTIONS, parseCoachAnswer } from './coach-validation'
import { dailyValues, measureFocus, textsBetween } from './focus-metrics'
import { COACH_FAILED_MESSAGE, type CoachModel } from './groq-coach'

export const NOT_ENOUGH_MESSAGE = 'Dictate at least 300 words this week to get a review'
export const NO_API_KEY_MESSAGE = 'Add your Groq API key in Settings'
export const REVIEW_RUNNING_MESSAGE = 'A review is already running'
export const OPTION_GONE_MESSAGE = 'This focus option no longer exists'
export const NO_ACTIVE_FOCUS_MESSAGE = 'There is no active focus'
export const INVALID_TARGET_MESSAGE = 'Invalid target'

const DAY_MS = 86_400_000

export interface CoachServiceDeps {
  store: CoachStore
  readRows: (fromIso: string, toIso: string) => DatedText[]
  model: CoachModel
  getSettings: () => { language: string; coachModel: string; fillerWords: string[] }
  hasApiKey: () => boolean
  now: () => Date
  random?: () => number
}

function toId(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) throw new Error(`Invalid ${label} id`)
  return value
}

function toTarget(value: unknown): number | null {
  if (value === null) return null
  if (!isValidTargetPercent(value)) throw new Error(INVALID_TARGET_MESSAGE)
  return value
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function statsOf(patterns: SpeechPatterns): CoachStats {
  const fillers = patterns.fillers.reduce((sum, filler) => sum + filler.count, 0)
  return {
    rawWords: patterns.rawWords,
    fillerPer100: patterns.rawWords === 0 ? 0 : round1((fillers * 100) / patterns.rawWords),
    averageSentence: patterns.sentences?.averageWords ?? null,
    longPercent: patterns.sentences?.longPercent ?? null
  }
}

function targetsOf(patterns: SpeechPatterns): string[][] {
  return [...patterns.fillers.filter((filler) => filler.count > 0).map((filler) => filler.word), ...patterns.phrases.map((phrase) => phrase.phrase)].map((text) =>
    tokenizeWords(text).map((token) => token.key)
  )
}

function wordCount(texts: string[]): number {
  return texts.reduce((sum, text) => sum + tokenizeWords(text).length, 0)
}

export class CoachService {
  private reviewing = false

  constructor(private readonly deps: CoachServiceDeps) {}

  view(): CoachView {
    const now = this.deps.now()
    this.closeExpired(now)
    const latest = this.deps.store.latestReview()
    const focus = this.deps.store.latestFocus()
    const texts = this.weekTexts(now)
    return {
      latest: latest === null ? null : this.detailOf(latest),
      focus: focus === null || focus.status === 'replaced' ? null : this.progressOf(focus, now),
      history: this.deps.store.listReviews(),
      canReview: hasEnoughData(wordCount(texts), sentenceCandidates(texts).length),
      hasApiKey: this.deps.hasApiKey(),
      reviewing: this.reviewing
    }
  }

  async review(): Promise<CoachReviewDetail> {
    if (this.reviewing) throw new Error(REVIEW_RUNNING_MESSAGE)
    this.reviewing = true
    try {
      return await this.runReview()
    } finally {
      this.reviewing = false
    }
  }

  getReview(id: unknown): CoachReviewDetail {
    const review = this.deps.store.getReview(toId(id, 'review'))
    if (review === null) throw new Error('Review not found')
    return this.detailOf(review)
  }

  deleteReview(id: unknown): void {
    this.deps.store.deleteReview(toId(id, 'review'))
  }

  startFocus(reviewId: unknown, optionIndex: unknown, targetPercent: unknown): FocusProgress {
    const id = toId(reviewId, 'review')
    if (typeof optionIndex !== 'number' || !Number.isInteger(optionIndex) || optionIndex < 0) throw new Error('Invalid focus option')
    const target = toTarget(targetPercent)
    const now = this.deps.now()
    this.closeExpired(now)
    const latest = this.deps.store.latestReview()
    if (latest === null || latest.id !== id) throw new Error(OPTION_GONE_MESSAGE)
    const option = latest.focusOptions[optionIndex]
    if (option === undefined) throw new Error(OPTION_GONE_MESSAGE)
    const input = {
      reviewId: id,
      kind: option.kind,
      expression: option.expression,
      title: option.title,
      baseline: option.baseline,
      targetPercent: target,
      startedAt: now.toISOString(),
      endsAt: new Date(now.getTime() + FOCUS_DAYS * DAY_MS).toISOString()
    }
    const active = this.deps.store.activeFocus()
    const focus = active === null ? this.deps.store.insertFocus(input) : this.deps.store.replaceFocus(active.id, this.measureSince(active, now), input)
    return this.progressOf(focus, now)
  }

  updateFocusTarget(targetPercent: unknown): FocusProgress {
    const target = toTarget(targetPercent)
    const now = this.deps.now()
    this.closeExpired(now)
    const active = this.deps.store.activeFocus()
    if (active === null) throw new Error(NO_ACTIVE_FOCUS_MESSAGE)
    this.deps.store.setFocusTarget(active.id, target)
    return this.progressOf({ ...active, targetPercent: target }, now)
  }

  private async runReview(): Promise<CoachReviewDetail> {
    const now = this.deps.now()
    const settings = this.deps.getSettings()
    const windowStart = new Date(now.getTime() - REVIEW_WINDOW_DAYS * DAY_MS).toISOString()
    const texts = this.weekTexts(now)
    const candidates = sentenceCandidates(texts)
    if (!hasEnoughData(wordCount(texts), candidates.length)) throw new Error(NOT_ENOUGH_MESSAGE)
    const patterns = computeSpeechPatterns(
      texts.map((text) => ({ rawText: text, finalText: text })),
      null,
      settings.fillerWords
    )
    const sample = buildSample(candidates, targetsOf(patterns), this.deps.random ?? Math.random)
    const previous = this.deps.store.latestReview()
    let raw: unknown
    try {
      raw = await this.deps.model.review(buildCoachSystemPrompt(settings.language), buildCoachUserMessage({ patterns, sample, previous }))
    } catch (error) {
      if (error instanceof MissingApiKeyError) throw new Error(NO_API_KEY_MESSAGE)
      if (error instanceof InvalidCoachAnswerError) throw error
      throw new Error(COACH_FAILED_MESSAGE, { cause: error })
    }
    const answer = parseCoachAnswer(raw, sample)
    const focusOptions: FocusOption[] = answer.focusOptions
      .flatMap((option) => {
        const baseline = measureFocus(option, texts)
        return baseline === null || baseline === 0 ? [] : [{ ...option, baseline }]
      })
      .slice(0, MAX_FOCUS_OPTIONS)
    const review = this.deps.store.insertReview({
      ...answer,
      progress: previous === null ? null : answer.progress,
      focusOptions,
      createdAt: now.toISOString(),
      windowStart,
      windowEnd: now.toISOString(),
      language: settings.language,
      model: settings.coachModel,
      stats: statsOf(patterns)
    })
    return this.detailOf(review)
  }

  private weekTexts(now: Date): string[] {
    const start = new Date(now.getTime() - REVIEW_WINDOW_DAYS * DAY_MS).toISOString()
    const endExclusive = new Date(now.getTime() + 1).toISOString()
    return this.deps.readRows(start, endExclusive).map((row) => row.rawText)
  }

  private detailOf(review: CoachReview): CoachReviewDetail {
    return { review, previousStats: this.deps.store.previousStats(review.id) }
  }

  private measureSince(focus: CoachFocus, until: Date): number | null {
    const end = until.toISOString() < focus.endsAt ? until.toISOString() : focus.endsAt
    return measureFocus(focus, textsBetween(this.deps.readRows(focus.startedAt, focus.endsAt), focus.startedAt, end))
  }

  private closeExpired(now: Date): void {
    const active = this.deps.store.activeFocus()
    if (active === null || now.toISOString() < active.endsAt) return
    this.deps.store.closeFocus(active.id, 'done', this.measureSince(active, now))
  }

  private progressOf(focus: CoachFocus, now: Date): FocusProgress {
    const rows = this.deps.readRows(focus.startedAt, focus.endsAt)
    const days = dailyValues(focus, rows, focus.startedAt, focus.endsAt, now)
    const todayIndex = days.findIndex((day) => day.date === localDayKey(now))
    return {
      focus,
      targetValue: targetValueOf(focus.baseline, focus.targetPercent),
      current: focus.status === 'active' ? this.measureSince(focus, now) : focus.finalValue,
      days,
      dayNumber: todayIndex === -1 ? FOCUS_DAYS : Math.min(FOCUS_DAYS, todayIndex + 1)
    }
  }
}
