import { describe, expect, it } from 'vitest'
import { INVALID_ANSWER_MESSAGE, parseCoachAnswer } from './coach-validation'

const SAMPLE = ['Então tipo a gente precisa revisar o projeto hoje', 'Eu acho que o cliente vai gostar']

function answer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    summary: '  Você usa muito "tipo".  ',
    progress: null,
    suggestions: [{ youSaid: 'Tipo, a gente precisa revisar', tryInstead: 'A gente precisa revisar', why: 'Mais direto.' }],
    alternatives: [{ expression: 'tipo', options: ['por exemplo', 'como'] }],
    tips: ['Comece pela conclusão.'],
    focusOptions: [{ kind: 'expression', expression: 'tipo', title: 'Menos tipo', why: 'Aparece muito.' }],
    ...overrides
  }
}

describe('parsing a valid answer', () => {
  it('trims the texts', () => {
    expect(parseCoachAnswer(answer(), SAMPLE).summary).toBe('Você usa muito "tipo".')
  })

  it('keeps a quote that matches the sample ignoring case and punctuation', () => {
    expect(parseCoachAnswer(answer(), SAMPLE).suggestions).toHaveLength(1)
  })

  it('ignores an invalid progress line', () => {
    expect(parseCoachAnswer(answer({ progress: 42 }), SAMPLE).progress).toBeNull()
  })
})

describe('rejecting invalid answers', () => {
  it('throws when the answer is not an object', () => {
    expect(() => parseCoachAnswer('texto', SAMPLE)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('throws without a summary', () => {
    expect(() => parseCoachAnswer(answer({ summary: '' }), SAMPLE)).toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('clips a summary over 600 characters instead of rejecting the answer', () => {
    const summary = parseCoachAnswer(answer({ summary: 'Você repete muito. '.repeat(40) }), SAMPLE).summary
    expect(summary.length).toBeLessThanOrEqual(600)
    expect(summary.endsWith('…')).toBe(true)
  })

  it('clips a suggestion reason over 400 characters instead of dropping the suggestion', () => {
    const suggestions = [{ youSaid: 'Tipo, a gente precisa revisar', tryInstead: 'A gente precisa revisar', why: 'Mais direto. '.repeat(40) }]
    expect(parseCoachAnswer(answer({ suggestions }), SAMPLE).suggestions[0]?.why.length).toBeLessThanOrEqual(400)
  })

  it('clips a tip over 300 characters instead of dropping it', () => {
    expect(parseCoachAnswer(answer({ tips: ['Comece pela conclusão. '.repeat(20)] }), SAMPLE).tips).toHaveLength(1)
  })

  it('throws when no quote is real', () => {
    const invented = [{ youSaid: 'uma frase inventada', tryInstead: 'x', why: 'y' }]
    expect(() => parseCoachAnswer(answer({ suggestions: invented }), SAMPLE)).toThrow(INVALID_ANSWER_MESSAGE)
  })
})

describe('checking quotes', () => {
  it('drops a quote shorter than 3 words', () => {
    const short = [{ youSaid: 'tipo', tryInstead: 'x', why: 'y' }, ...(answer()['suggestions'] as unknown[])]
    expect(parseCoachAnswer(answer({ suggestions: short }), SAMPLE).suggestions.map((item) => item.youSaid)).toEqual(['Tipo, a gente precisa revisar'])
  })

  it('drops a quote over 400 characters', () => {
    const long = [{ youSaid: 'a gente '.repeat(60), tryInstead: 'x', why: 'y' }, ...(answer()['suggestions'] as unknown[])]
    expect(parseCoachAnswer(answer({ suggestions: long }), SAMPLE).suggestions).toHaveLength(1)
  })

  it('keeps the real quote and drops the invented one', () => {
    const mixed = [
      { youSaid: 'uma frase inventada', tryInstead: 'x', why: 'y' },
      { youSaid: 'o cliente vai gostar', tryInstead: 'x', why: 'y' }
    ]
    expect(parseCoachAnswer(answer({ suggestions: mixed }), SAMPLE).suggestions.map((item) => item.youSaid)).toEqual(['o cliente vai gostar'])
  })
})

describe('cleaning lists', () => {
  it('cuts suggestions to 5', () => {
    const many = Array.from({ length: 7 }, () => ({ youSaid: 'o cliente vai gostar', tryInstead: 'x', why: 'y' }))
    expect(parseCoachAnswer(answer({ suggestions: many }), SAMPLE).suggestions).toHaveLength(5)
  })

  it('drops an alternative with fewer than 2 options', () => {
    expect(parseCoachAnswer(answer({ alternatives: [{ expression: 'tipo', options: ['como'] }] }), SAMPLE).alternatives).toEqual([])
  })

  it('cuts the options of an alternative to 3', () => {
    const alternatives = [{ expression: 'tipo', options: ['a', 'b', 'c', 'd'] }]
    expect(parseCoachAnswer(answer({ alternatives }), SAMPLE).alternatives[0]?.options).toEqual(['a', 'b', 'c'])
  })

  it('cuts alternatives to 6', () => {
    const alternatives = Array.from({ length: 8 }, (_, index) => ({ expression: `e${index}`, options: ['a', 'b'] }))
    expect(parseCoachAnswer(answer({ alternatives }), SAMPLE).alternatives).toHaveLength(6)
  })

  it('cuts tips to 4 and drops empty ones', () => {
    expect(parseCoachAnswer(answer({ tips: ['a', '', 'b', 'c', 'd', 'e'] }), SAMPLE).tips).toEqual(['a', 'b', 'c', 'd'])
  })
})

describe('cleaning focus options', () => {
  it('drops unknown kinds and expressions over 5 words', () => {
    const options = [
      { kind: 'words', expression: 'x', title: 't', why: 'w' },
      { kind: 'expression', expression: 'um dois três quatro cinco seis', title: 't', why: 'w' }
    ]
    expect(parseCoachAnswer(answer({ focusOptions: options }), SAMPLE).focusOptions).toEqual([])
  })

  it('counts the same kind and expression once', () => {
    const options = [
      { kind: 'expression', expression: 'Tipo', title: 'a', why: 'w' },
      { kind: 'expression', expression: 'tipo', title: 'b', why: 'w' }
    ]
    expect(parseCoachAnswer(answer({ focusOptions: options }), SAMPLE).focusOptions.map((option) => option.title)).toEqual(['a'])
  })

  it('clears the expression of sentence kinds', () => {
    const options = [{ kind: 'averageSentence', expression: 'ignorado', title: 'Frases curtas', why: 'w' }]
    expect(parseCoachAnswer(answer({ focusOptions: options }), SAMPLE).focusOptions[0]?.expression).toBeNull()
  })
})
