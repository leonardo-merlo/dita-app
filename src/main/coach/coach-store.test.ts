import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from '../storage/database'
import { CoachStore, type NewCoachFocus, type NewCoachReview } from './coach-store'

let store: CoachStore

function review(createdAt: string, summary: string, rawWords = 500): NewCoachReview {
  return {
    createdAt,
    windowStart: createdAt,
    windowEnd: createdAt,
    language: 'pt',
    model: 'coach-model',
    stats: { rawWords, fillerPer100: 12, averageSentence: 12.5, longPercent: 0 },
    summary,
    progress: null,
    suggestions: [{ youSaid: 'a', tryInstead: 'b', why: 'c' }],
    alternatives: [],
    tips: ['dica'],
    focusOptions: [{ kind: 'expression', expression: 'tipo', title: 'Menos tipo', why: 'w', baseline: 8 }]
  }
}

function focus(reviewId: number | null): NewCoachFocus {
  return { reviewId, kind: 'expression', expression: 'tipo', title: 'Menos tipo', baseline: 8, targetPercent: 25, startedAt: '2026-11-12T12:00:00.000Z', endsAt: '2026-11-19T12:00:00.000Z' }
}

beforeEach(() => {
  store = new CoachStore(openDatabase(':memory:'))
})

describe('storing reviews', () => {
  it('reads back what it saved', () => {
    const saved = store.insertReview(review('2026-11-12T12:00:00.000Z', 'Resumo'))
    expect(store.getReview(saved.id)).toEqual(saved)
  })

  it('returns the latest review and lists newest first', () => {
    store.insertReview(review('2026-11-05T12:00:00.000Z', 'Antes'))
    store.insertReview(review('2026-11-12T12:00:00.000Z', 'Depois'))
    expect(store.latestReview()?.summary).toBe('Depois')
    expect(store.listReviews().map((item) => item.summary)).toEqual(['Depois', 'Antes'])
  })

  it('gives the stats of the review before a given one', () => {
    store.insertReview(review('2026-11-05T12:00:00.000Z', 'Antes', 400))
    const second = store.insertReview(review('2026-11-12T12:00:00.000Z', 'Depois'))
    expect(store.previousStats(second.id)?.rawWords).toBe(400)
  })

  it('returns null stats for the first review', () => {
    const first = store.insertReview(review('2026-11-05T12:00:00.000Z', 'Antes'))
    expect(store.previousStats(first.id)).toBeNull()
  })
})

describe('deleting reviews', () => {
  it('removes the review and keeps its focus without a reference', () => {
    const saved = store.insertReview(review('2026-11-12T12:00:00.000Z', 'Resumo'))
    store.insertFocus(focus(saved.id))
    store.deleteReview(saved.id)
    expect(store.getReview(saved.id)).toBeNull()
    expect(store.activeFocus()?.reviewId).toBeNull()
  })
})

describe('storing focuses', () => {
  it('starts a focus as active without a final value', () => {
    const started = store.insertFocus(focus(null))
    expect(store.activeFocus()).toEqual({ ...started, status: 'active', finalValue: null })
  })

  it('closes a focus with its final value', () => {
    const started = store.insertFocus(focus(null))
    store.closeFocus(started.id, 'done', 4.5)
    expect(store.activeFocus()).toBeNull()
    expect(store.latestFocus()).toMatchObject({ status: 'done', finalValue: 4.5 })
  })

  it('reads a focus by id and returns null for an unknown id', () => {
    const started = store.insertFocus(focus(null))
    expect(store.getFocus(started.id)).toEqual(started)
    expect(store.getFocus(999)).toBeNull()
  })

  it('does not reopen or rewrite a closed focus', () => {
    const started = store.insertFocus(focus(null))
    store.closeFocus(started.id, 'done', 4.5)
    store.closeFocus(started.id, 'replaced', 9)
    expect(store.getFocus(started.id)).toMatchObject({ status: 'done', finalValue: 4.5 })
  })

  it('replaces the active focus and starts the next one together', () => {
    const first = store.insertFocus(focus(null))
    const next = store.replaceFocus(first.id, 3, { ...focus(null), title: 'Outro' })
    expect(store.getFocus(first.id)).toMatchObject({ status: 'replaced', finalValue: 3 })
    expect(store.activeFocus()).toEqual(next)
  })

  it('keeps the old focus active when the new one cannot be saved', () => {
    const first = store.insertFocus(focus(null))
    expect(() => store.replaceFocus(first.id, 3, { ...focus(null), title: null as unknown as string })).toThrow()
    expect(store.activeFocus()?.id).toBe(first.id)
  })

  it('changes the target of a focus', () => {
    const started = store.insertFocus(focus(null))
    store.setFocusTarget(started.id, null)
    expect(store.activeFocus()?.targetPercent).toBeNull()
  })
})
