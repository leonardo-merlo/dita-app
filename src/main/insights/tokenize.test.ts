import { describe, expect, it } from 'vitest'
import { countKeySequence, splitSentences, tokenizeSentences, tokenizeWords } from './tokenize'

describe('splitting words', () => {
  it('keeps accents, inner apostrophes and hyphens', () => {
    expect(tokenizeWords("Olá, guarda-chuva d'água!").map((token) => token.text)).toEqual(['olá', 'guarda-chuva', "d'água"])
  })

  it('builds keys that ignore case and accents', () => {
    expect(tokenizeWords('Então É').map((token) => token.key)).toEqual(['entao', 'e'])
  })

  it('keeps accented words whole when the input is decomposed', () => {
    expect(tokenizeWords('então'.normalize('NFD')).map((token) => token.text)).toEqual(['então'])
  })

  it('returns nothing for punctuation only', () => {
    expect(tokenizeWords(' ... !? ')).toEqual([])
  })
})

describe('splitting sentences', () => {
  it('splits at punctuation and line breaks', () => {
    const sentences = tokenizeSentences('Oi. Tudo bem?\nSim… claro!')
    expect(sentences.map((tokens) => tokens.map((token) => token.text).join(' '))).toEqual(['oi', 'tudo bem', 'sim', 'claro'])
  })

  it('keeps dots inside numbers within one sentence', () => {
    const sentences = tokenizeSentences('Custa 1.500 reais. Ok')
    expect(sentences).toHaveLength(2)
    expect(sentences[0].map((token) => token.text)).toEqual(['custa', '1', '500', 'reais'])
  })

  it('drops empty sentences', () => {
    expect(tokenizeSentences('... !!')).toEqual([])
  })
})

describe('splitting sentences as text', () => {
  it('splits at end punctuation and line breaks and keeps the original text', () => {
    expect(splitSentences('Oi, Ana! Tudo bem\nSim')).toEqual(['Oi, Ana', ' Tudo bem', 'Sim'])
  })
})

describe('counting key sequences', () => {
  it('counts every start position of the sequence', () => {
    expect(countKeySequence(['na', 'verdade', 'eu', 'na', 'verdade'], ['na', 'verdade'])).toBe(2)
  })

  it('returns 0 for an empty sequence', () => {
    expect(countKeySequence(['tipo'], [])).toBe(0)
  })
})
