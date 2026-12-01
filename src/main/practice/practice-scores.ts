import { CRITERIA, EVOLUTION_DAYS, MIN_EVOLUTION_DAYS, SCORE_WINDOW } from '@shared/practice'
import type { CriterionAverage, CriterionKey, CriterionScore, PracticeAttempt, PracticeFeedback, ScorePoint } from '@shared/types'

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function totalScore(criteria: Record<CriterionKey, CriterionScore>): number {
  return CRITERIA.reduce((sum, key) => sum + criteria[key].score, 0)
}

export function recentScored(attempts: PracticeAttempt[]): PracticeAttempt[] {
  return attempts.filter((attempt) => attempt.status === 'done' && attempt.score !== null && attempt.feedback !== null).slice(0, SCORE_WINDOW)
}

export function questionScore(attempts: PracticeAttempt[]): number | null {
  const scores = recentScored(attempts).flatMap((attempt) => (attempt.score === null ? [] : [attempt.score]))
  return scores.length === 0 ? null : Math.round(average(scores))
}

export function setScore(scores: Array<number | null>): number | null {
  const known = scores.filter((score): score is number => score !== null)
  return known.length === 0 ? null : Math.round(average(known))
}

export function criterionAverages(attempts: PracticeAttempt[]): CriterionAverage[] {
  const feedbacks = attempts.flatMap((attempt): PracticeFeedback[] => (attempt.feedback === null ? [] : [attempt.feedback]))
  if (feedbacks.length === 0) return []
  return CRITERIA.map((key) => ({ key, average: Math.round(average(feedbacks.map((feedback) => feedback.criteria[key].score)) * 10) / 10 }))
}

export function weakestCriterion(averages: CriterionAverage[]): CriterionKey | null {
  let weakest: CriterionAverage | null = null
  for (const item of averages) if (weakest === null || item.average < weakest.average) weakest = item
  return weakest?.key ?? null
}

export function localDay(iso: string): string {
  const date = new Date(iso)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function scoreEvolution(attempts: PracticeAttempt[]): ScorePoint[] {
  const byDay = new Map<string, number[]>()
  for (const attempt of attempts) {
    if (attempt.status !== 'done' || attempt.score === null) continue
    const day = localDay(attempt.createdAt)
    byDay.set(day, [...(byDay.get(day) ?? []), attempt.score])
  }
  const points = [...byDay.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(-EVOLUTION_DAYS)
    .map(([day, scores]) => ({ day, score: Math.round(average(scores)) }))
  return points.length < MIN_EVOLUTION_DAYS ? [] : points
}
