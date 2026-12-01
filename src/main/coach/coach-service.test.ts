import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_FILLER_WORDS } from '@shared/insights'
import { openDatabase } from '../storage/database'
import { MissingApiKeyError } from '../transcription/transcriber'
import type { DatedText } from './coach-rows'
import { CoachService, INVALID_TARGET_MESSAGE, NO_ACTIVE_FOCUS_MESSAGE, NO_API_KEY_MESSAGE, NOT_ENOUGH_MESSAGE, OPTION_GONE_MESSAGE, REVIEW_RUNNING_MESSAGE } from './coach-service'
import { CoachStore } from './coach-store'
import { INVALID_ANSWER_MESSAGE } from './coach-validation'
import { COACH_FAILED_MESSAGE, type CoachModel } from './groq-coach'

const DAY_MS = 86_400_000
const ANSWER = {
  summary: 'Você usa muito "tipo".',
  progress: null,
  suggestions: [{ youSaid: 'tipo a gente precisa revisar o projeto', tryInstead: 'A gente precisa revisar o projeto', why: 'Mais direto.' }],
  alternatives: [{ expression: 'tipo', options: ['por exemplo', 'como'] }],
  tips: ['Pause em vez de dizer tipo.', 'Comece pela conclusão.'],
  focusOptions: [
    { kind: 'expression', expression: 'tipo', title: 'Diga menos tipo', why: 'Aparece em toda frase.' },
    { kind: 'averageSentence', expression: null, title: 'Frases mais curtas', why: 'Mais fácil de seguir.' },
    { kind: 'longSentences', expression: null, title: 'Menos frases longas', why: 'Perdem a atenção.' }
  ]
}

let clock: Date
let rows: DatedText[]
let store: CoachStore

function weekRows(): DatedText[] {
  return Array.from({ length: 20 }, (_, index) => ({
    createdAt: new Date(2026, 10, 12 - (index % 6), 9).toISOString(),
    rawText: `Então tipo a gente precisa revisar o projeto número ${index} hoje com calma. Tipo eu acho que o cliente ${index} vai gostar do resultado final.`
  }))
}

function answering(answer: unknown = ANSWER): CoachModel {
  return { review: vi.fn(async () => answer) }
}

function failing(error: Error): CoachModel {
  return { review: vi.fn(async () => Promise.reject(error)) }
}

function createService(model: CoachModel = answering()): CoachService {
  return new CoachService({
    store,
    readRows: (fromIso, toIso) => rows.filter((row) => row.createdAt >= fromIso && row.createdAt < toIso),
    model,
    getSettings: () => ({ language: 'pt', coachModel: 'coach-model', fillerWords: [...DEFAULT_FILLER_WORDS] }),
    hasApiKey: () => true,
    now: () => clock,
    random: () => 0.999
  })
}

function addRow(offsetMs: number, rawText: string): void {
  rows.push({ createdAt: new Date(clock.getTime() + offsetMs).toISOString(), rawText })
}

beforeEach(() => {
  clock = new Date(2026, 10, 12, 12)
  rows = weekRows()
  store = new CoachStore(openDatabase(':memory:'))
})

describe('reading the coach view', () => {
  it('blocks a review for a quiet week', () => {
    rows = rows.slice(0, 2)
    expect(createService().view().canReview).toBe(false)
  })

  it('allows a review with enough words and sentences', () => {
    expect(createService().view()).toMatchObject({ canReview: true, latest: null, focus: null, history: [] })
  })
})

describe('running a review', () => {
  it('rejects a quiet week', async () => {
    rows = rows.slice(0, 2)
    await expect(createService().review()).rejects.toThrow(NOT_ENOUGH_MESSAGE)
  })

  it('saves the focus options with baselines measured by the app', async () => {
    const detail = await createService().review()
    expect(detail.review.focusOptions.map((option) => [option.title, option.baseline])).toEqual([
      ['Diga menos tipo', 8],
      ['Frases mais curtas', 12.5]
    ])
  })

  it('stores the week stats', async () => {
    const detail = await createService().review()
    expect(detail.review.stats).toEqual({ rawWords: 500, fillerPer100: 12, averageSentence: 12.5, longPercent: 0 })
  })

  it('sends the language and the tagged sample to the model', async () => {
    const model = answering()
    await createService(model).review()
    expect(model.review).toHaveBeenCalledWith(expect.stringContaining('Write every text in Portuguese.'), expect.stringContaining('<sentences>\n- '))
  })

  it('maps a missing API key', async () => {
    await expect(createService(failing(new MissingApiKeyError())).review()).rejects.toThrow(NO_API_KEY_MESSAGE)
  })

  it('maps any other model failure', async () => {
    await expect(createService(failing(new Error('boom'))).review()).rejects.toThrow(COACH_FAILED_MESSAGE)
  })

  it('keeps the model error as the cause of the failure', async () => {
    const original = new Error('boom')
    await expect(createService(failing(original)).review()).rejects.toMatchObject({ cause: original })
  })

  it('saves nothing when the answer has no real quote', async () => {
    const invented = { ...ANSWER, suggestions: [{ youSaid: 'frase inventada', tryInstead: 'x', why: 'y' }] }
    await expect(createService(answering(invented)).review()).rejects.toThrow(INVALID_ANSWER_MESSAGE)
    expect(store.latestReview()).toBeNull()
  })

  it('allows one review at a time', async () => {
    let finish: (value: unknown) => void = () => undefined
    const model: CoachModel = { review: () => new Promise((resolve) => (finish = resolve)) }
    const service = createService(model)
    const first = service.review()
    await expect(service.review()).rejects.toThrow(REVIEW_RUNNING_MESSAGE)
    finish(ANSWER)
    await expect(first).resolves.toBeDefined()
  })

  it('keeps the model progress line only when there is a previous review', async () => {
    const service = createService(answering({ ...ANSWER, progress: 'Melhorou.' }))
    const first = await service.review()
    clock = new Date(clock.getTime() + DAY_MS)
    const second = await service.review()
    expect(first.review.progress).toBeNull()
    expect(second.review.progress).toBe('Melhorou.')
  })

  it('keeps the first 3 options that have a baseline', async () => {
    const options = [
      ANSWER.focusOptions[0],
      { kind: 'expression', expression: 'inexistente', title: 'Sem dados', why: 'w' },
      ANSWER.focusOptions[1],
      { kind: 'expression', expression: 'eu acho', title: 'Diga menos eu acho', why: 'w' }
    ]
    const detail = await createService(answering({ ...ANSWER, focusOptions: options })).review()
    expect(detail.review.focusOptions.map((option) => option.title)).toEqual(['Diga menos tipo', 'Frases mais curtas', 'Diga menos eu acho'])
  })

  it('allows a new review after a failed one', async () => {
    const review = vi.fn().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce(ANSWER)
    const service = createService({ review })
    await expect(service.review()).rejects.toThrow(COACH_FAILED_MESSAGE)
    await expect(service.review()).resolves.toBeDefined()
  })

  it('shows the stats of the previous review', async () => {
    const service = createService()
    const first = await service.review()
    clock = new Date(clock.getTime() + DAY_MS)
    const second = await service.review()
    expect(second.previousStats).toEqual(first.review.stats)
  })
})

describe('starting a focus', () => {
  it('starts with a target lowered from the baseline', async () => {
    const service = createService()
    const { review } = await service.review()
    expect(service.startFocus(review.id, 0, 25)).toMatchObject({ targetValue: 6, dayNumber: 1, focus: { status: 'active', baseline: 8 } })
  })

  it('starts without a target', async () => {
    const service = createService()
    const { review } = await service.review()
    expect(service.startFocus(review.id, 1, null).targetValue).toBeNull()
  })

  it('rejects a target outside 1 to 90', async () => {
    const service = createService()
    const { review } = await service.review()
    expect(() => service.startFocus(review.id, 0, 95)).toThrow(INVALID_TARGET_MESSAGE)
  })

  it('rejects a missing option', async () => {
    const service = createService()
    const { review } = await service.review()
    expect(() => service.startFocus(review.id, 5, 25)).toThrow(OPTION_GONE_MESSAGE)
  })

  it('rejects an option of a review that is not the latest', async () => {
    const service = createService()
    const first = await service.review()
    clock = new Date(clock.getTime() + DAY_MS)
    await service.review()
    expect(() => service.startFocus(first.review.id, 0, 25)).toThrow(OPTION_GONE_MESSAGE)
  })

  it('replaces the active focus', async () => {
    const service = createService()
    const { review } = await service.review()
    const first = service.startFocus(review.id, 0, 25)
    const second = service.startFocus(review.id, 1, 25)
    expect(store.activeFocus()?.id).toBe(second.focus.id)
    expect(first.focus.id).not.toBe(second.focus.id)
  })
})

describe('replacing a focus', () => {
  it('keeps the value measured until the replacement', async () => {
    const service = createService()
    const { review } = await service.review()
    const first = service.startFocus(review.id, 0, 25)
    addRow(60 * 60_000, 'tipo tipo um dois três quatro cinco seis sete oito')
    clock = new Date(clock.getTime() + 2 * 60 * 60_000)
    service.startFocus(review.id, 1, 25)
    expect(store.getFocus(first.focus.id)).toMatchObject({ status: 'replaced', finalValue: 20 })
  })
})

describe('following the active focus', () => {
  it('counts the day number by local calendar day', async () => {
    clock = new Date(2026, 10, 12, 23)
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    clock = new Date(2026, 10, 13, 8)
    expect(service.view().focus?.dayNumber).toBe(2)
  })

  it('stops the day number at 7', async () => {
    clock = new Date(2026, 10, 12, 23)
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    clock = new Date(clock.getTime() + 6 * DAY_MS + 22 * 3_600_000)
    const focus = service.view().focus
    expect(focus?.dayNumber).toBe(7)
    expect(focus?.days).toHaveLength(8)
  })

  it('edits the target', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    expect(service.updateFocusTarget(40).targetValue).toBe(4.8)
  })

  it('rejects a target edit without an active focus', () => {
    expect(() => createService().updateFocusTarget(25)).toThrow(NO_ACTIVE_FOCUS_MESSAGE)
  })

  it('measures what was dictated since the start, per day', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    addRow(60 * 60_000, 'tipo tipo um dois três quatro cinco seis sete oito')
    clock = new Date(clock.getTime() + 2 * 60 * 60_000)
    const focus = service.view().focus
    expect(focus?.current).toBe(20)
    expect(focus?.days).toHaveLength(8)
    expect(focus?.days[0]?.value).toBe(20)
  })
})

describe('closing a focus', () => {
  it('closes after 7 days with the value of the whole week', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    addRow(DAY_MS, 'um dois três quatro cinco seis sete oito nove dez')
    clock = new Date(clock.getTime() + 8 * DAY_MS)
    expect(service.view().focus?.focus).toMatchObject({ status: 'done', finalValue: 0 })
  })

  it('ignores a row dictated after the end', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    addRow(DAY_MS, 'um dois três quatro cinco seis sete oito nove dez')
    addRow(8 * DAY_MS, 'tipo tipo tipo tipo')
    clock = new Date(clock.getTime() + 9 * DAY_MS)
    expect(service.view().focus?.focus.finalValue).toBe(0)
  })

  it('closes with no value when nothing was dictated', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    clock = new Date(clock.getTime() + 8 * DAY_MS)
    expect(service.view().focus?.focus.finalValue).toBeNull()
  })

  it('keeps the focus when its review is deleted', async () => {
    const service = createService()
    const { review } = await service.review()
    service.startFocus(review.id, 0, 25)
    service.deleteReview(review.id)
    expect(store.activeFocus()?.reviewId).toBeNull()
  })
})
