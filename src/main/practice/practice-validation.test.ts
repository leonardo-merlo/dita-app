import { describe, expect, it } from 'vitest'
import { INVALID_ANSWER_MESSAGE } from '../coach/coach-validation'
import { parsePracticeAnswer } from './practice-validation'

const ANSWER_TEXT = 'Então eu trabalhei com atendimento comercial por cinco anos e hoje sou desenvolvedor.'

function criterion(score: unknown = 15): Record<string, unknown> {
  return { score, reason: 'Motivo.' }
}

function raw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    summary: '  Boa resposta.  ',
    criteria: { clarity: criterion(), persuasion: criterion(12), wording: criterion(), relevance: criterion(), delivery: criterion() },
    strengths: ['Começo claro.'],
    fixes: [{ youSaid: 'eu trabalhei com atendimento comercial', tryInstead: 'I led sales', why: 'Mais forte.' }],
    rewrite: 'A better answer.',
    progress: 'Melhorou.',
    ...overrides
  }
}

describe('accepting an answer the model wrote too long or in a looser shape', () => {
  const LONG_SUMMARY = `${'O candidato respondeu de forma relevante, com projetos concretos. '.repeat(11)}Fim.`

  it('clips a summary over 400 characters instead of rejecting the answer', () => {
    const summary = parsePracticeAnswer(raw({ summary: LONG_SUMMARY }), ANSWER_TEXT, false, null).summary
    expect(summary.length).toBeLessThanOrEqual(400)
    expect(summary.endsWith('…')).toBe(true)
  })

  it('clips a criterion reason over 300 characters instead of rejecting the answer', () => {
    const criteria = { clarity: { score: 12, reason: 'Motivo longo. '.repeat(30) }, persuasion: criterion(), wording: criterion(), relevance: criterion(), delivery: criterion() }
    expect(parsePracticeAnswer(raw({ criteria }), ANSWER_TEXT, false, null).criteria.clarity.reason.length).toBeLessThanOrEqual(300)
  })

  it('reads adjustments wrapped in an items object', () => {
    const direction = { adjustments: { items: [{ action: 'cut', text: 'eu trabalhei com atendimento comercial', why: 'Repetição.' }] } }
    expect(parsePracticeAnswer(raw({ direction }), ANSWER_TEXT, false, null).direction?.adjustments).toHaveLength(1)
  })

  it('reads a timing sent next to the direction instead of inside it', () => {
    const direction = { missing: ['Resultado do projeto'] }
    const timing = { targetSeconds: 90, advice: 'Adicione 30 segundos de resultados.' }
    expect(parsePracticeAnswer(raw({ direction, timing }), ANSWER_TEXT, false, 90).direction?.timing).toEqual(timing)
  })
})

describe('parsing a valid answer', () => {
  it('keeps the scores, the real fix and trims strings', () => {
    const feedback = parsePracticeAnswer(raw(), ANSWER_TEXT, true, null)
    expect(feedback.summary).toBe('Boa resposta.')
    expect(feedback.criteria.persuasion.score).toBe(12)
    expect(feedback.fixes).toHaveLength(1)
  })

  it('sets progress to null without a previous attempt', () => {
    expect(parsePracticeAnswer(raw(), ANSWER_TEXT, false, null).progress).toBeNull()
  })

  it('keeps at most 3 strengths', () => {
    expect(parsePracticeAnswer(raw({ strengths: ['a', 'b', 'c', 'd'] }), ANSWER_TEXT, false, null).strengths).toEqual(['a', 'b', 'c'])
  })
})

describe('rejecting an answer', () => {
  it('throws when a criterion is missing', () => {
    const criteria = { clarity: criterion(), persuasion: criterion(), wording: criterion(), relevance: criterion() }
    expect(() => parsePracticeAnswer(raw({ criteria }), ANSWER_TEXT, false, null)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('throws when a score is above 20', () => {
    const criteria = { clarity: criterion(21), persuasion: criterion(), wording: criterion(), relevance: criterion(), delivery: criterion() }
    expect(() => parsePracticeAnswer(raw({ criteria }), ANSWER_TEXT, false, null)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('throws when a score is not an integer', () => {
    const criteria = { clarity: criterion(12.5), persuasion: criterion(), wording: criterion(), relevance: criterion(), delivery: criterion() }
    expect(() => parsePracticeAnswer(raw({ criteria }), ANSWER_TEXT, false, null)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('throws when there is no valid strength', () => {
    expect(() => parsePracticeAnswer(raw({ strengths: [''] }), ANSWER_TEXT, false, null)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('throws when the rewrite is missing', () => {
    expect(() => parsePracticeAnswer(raw({ rewrite: null }), ANSWER_TEXT, false, null)).toThrow(INVALID_ANSWER_MESSAGE)
  })
})

describe('dropping fixes', () => {
  it('drops a fix whose quote is not in the answer', () => {
    const fixes = [{ youSaid: 'eu liderei uma equipe enorme', tryInstead: 'x', why: 'y' }]
    expect(parsePracticeAnswer(raw({ fixes }), ANSWER_TEXT, false, null).fixes).toEqual([])
  })

  it('drops a fix whose quote has fewer than 3 words', () => {
    const fixes = [{ youSaid: 'então eu', tryInstead: 'x', why: 'y' }]
    expect(parsePracticeAnswer(raw({ fixes }), ANSWER_TEXT, false, null).fixes).toEqual([])
  })
})

const DIRECTION = {
  structure: {
    framework: 'star',
    why: 'Pergunta sobre experiência.',
    steps: [
      { covered: true, tip: 'Bom contexto.' },
      { covered: false, tip: 'Diga a sua tarefa.' },
      { covered: true, tip: 'Ações claras.' },
      { covered: false, tip: 'Termine com um número.' }
    ]
  },
  missing: [],
  adjustments: [],
  selfQuestions: [],
  timing: { targetSeconds: 60, advice: 'Corte a introdução.' }
}

describe('reading the direction', () => {
  it('keeps a valid direction', () => {
    expect(parsePracticeAnswer(raw({ direction: DIRECTION }), ANSWER_TEXT, false, null).direction?.structure?.framework).toBe('star')
  })

  it('sets the question target as the timing target', () => {
    expect(parsePracticeAnswer(raw({ direction: DIRECTION }), ANSWER_TEXT, false, 90).direction?.timing).toEqual({ targetSeconds: 90, advice: 'Corte a introdução.' })
  })

  it('keeps the answer valid when the direction is broken', () => {
    const feedback = parsePracticeAnswer(raw({ direction: 'oops' }), ANSWER_TEXT, false, null)
    expect([feedback.direction, feedback.criteria.persuasion.score]).toEqual([null, 12])
  })

  it('sets the direction to null when it is missing', () => {
    expect(parsePracticeAnswer(raw(), ANSWER_TEXT, false, null).direction).toBeNull()
  })
})
