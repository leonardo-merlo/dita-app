import { describe, expect, it } from 'vitest'
import type { AttemptStatus, CriterionKey, CriterionScore, PracticeAttempt } from '@shared/types'
import { criterionAverages, localDay, questionScore, scoreEvolution, setScore, totalScore, weakestCriterion } from './practice-scores'
import { EMPTY_VOICE } from './voice-metrics'

function criteria(values: [number, number, number, number, number]): Record<CriterionKey, CriterionScore> {
  const [clarity, persuasion, wording, relevance, delivery] = values
  return {
    clarity: { score: clarity, reason: 'r' },
    persuasion: { score: persuasion, reason: 'r' },
    wording: { score: wording, reason: 'r' },
    relevance: { score: relevance, reason: 'r' },
    delivery: { score: delivery, reason: 'r' }
  }
}

function attempt(id: number, values: [number, number, number, number, number] | null, status: AttemptStatus = 'done'): PracticeAttempt {
  const scored = values === null ? null : criteria(values)
  return {
    id,
    questionId: 1,
    dictationId: null,
    createdAt: `2026-11-${String(10 + id).padStart(2, '0')}T12:00:00.000Z`,
    answerText: 'a',
    durationMs: 1000,
    voice: EMPTY_VOICE,
    status,
    score: scored === null ? null : totalScore(scored),
    feedback: scored === null ? null : { summary: 's', criteria: scored, strengths: ['x'], fixes: [], rewrite: 'r', progress: null, direction: null },
    model: null,
    error: null,
    comments: [],
    commenting: false
  }
}

describe('scoring an attempt', () => {
  it('adds the five criteria', () => {
    expect(totalScore(criteria([20, 10, 15, 12, 13]))).toBe(70)
  })
})

describe('scoring a question', () => {
  it('averages the last 3 scored attempts', () => {
    const attempts = [attempt(4, [16, 16, 16, 16, 16]), attempt(3, [14, 14, 14, 14, 14]), attempt(2, [12, 12, 12, 12, 12]), attempt(1, [2, 2, 2, 2, 2])]
    expect(questionScore(attempts)).toBe(70)
  })

  it('ignores failed attempts', () => {
    expect(questionScore([attempt(2, null, 'failed'), attempt(1, [12, 12, 12, 12, 12])])).toBe(60)
  })

  it('returns null without a scored attempt', () => {
    expect(questionScore([attempt(1, null, 'scoring')])).toBeNull()
  })
})

describe('scoring a set', () => {
  it('averages the question scores that exist', () => {
    expect(setScore([80, null, 61])).toBe(71)
  })

  it('returns null when no question was practiced', () => {
    expect(setScore([null, null])).toBeNull()
  })
})

describe('finding the weakest criterion', () => {
  it('averages each criterion with one decimal', () => {
    const averages = criterionAverages([attempt(2, [15, 10, 14, 16, 12]), attempt(1, [16, 11, 14, 16, 12])])
    expect(averages.find((item) => item.key === 'persuasion')?.average).toBe(10.5)
  })

  it('picks the lowest average', () => {
    expect(weakestCriterion(criterionAverages([attempt(1, [15, 10, 14, 16, 12])]))).toBe('persuasion')
  })

  it('picks the first criterion on a tie', () => {
    expect(weakestCriterion(criterionAverages([attempt(1, [15, 10, 10, 16, 12])]))).toBe('persuasion')
  })

  it('returns no averages and no weakest without scored attempts', () => {
    expect(weakestCriterion(criterionAverages([]))).toBeNull()
  })
})

function scoredOn(id: number, day: number, score: number, status: AttemptStatus = 'done'): PracticeAttempt {
  return { ...attempt(id, null, status), createdAt: new Date(2026, 9, day, 10, id % 60).toISOString(), score }
}

describe('building the score evolution', () => {
  it('averages the scores of each day', () => {
    const attempts = [scoredOn(1, 1, 60), scoredOn(2, 1, 71), scoredOn(3, 2, 80)]
    expect(scoreEvolution(attempts)).toEqual([
      { day: '2026-10-01', score: 66 },
      { day: '2026-10-02', score: 80 }
    ])
  })

  it('keeps only the last 20 days with answers', () => {
    const points = scoreEvolution(Array.from({ length: 25 }, (_, index) => scoredOn(index + 1, index + 1, 50)))
    expect(points.map((point) => point.day)).toEqual(Array.from({ length: 20 }, (_, index) => `2026-10-${String(index + 6).padStart(2, '0')}`))
  })

  it('returns no points with answers on a single day', () => {
    expect(scoreEvolution([scoredOn(1, 3, 60), scoredOn(2, 3, 70)])).toEqual([])
  })

  it('ignores answers that are not scored', () => {
    expect(scoreEvolution([scoredOn(1, 1, 60), { ...scoredOn(2, 2, 0, 'failed'), score: null }])).toEqual([])
  })

  it('names the day in local time', () => {
    expect(localDay(new Date(2026, 0, 9, 23, 30).toISOString())).toBe('2026-01-09')
  })
})
