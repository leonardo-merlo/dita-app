import { describe, expect, it } from 'vitest'
import { computeCleanup, computeFillers, computePhrases, computeSentences, computeSpeechPatterns, computeTopWords, type TextRow } from './speech-patterns'

function rows(...texts: string[]): TextRow[] {
  return texts.map((rawText) => ({ rawText, finalText: rawText }))
}

function repeat(text: string, times: number): string[] {
  return Array.from({ length: times }, () => text)
}

describe('filler words', () => {
  it('counts single and multi-word fillers per 100 words', () => {
    const stats = computeFillers(rows('Tipo, eu acho. Na verdade tipo isso'), null, ['tipo', 'na verdade'])
    expect(stats.map((stat) => [stat.word, stat.count, stat.per100])).toEqual([
      ['tipo', 2, 28.57],
      ['na verdade', 1, 14.29]
    ])
  })

  it('matches ignoring case and accents', () => {
    expect(computeFillers(rows('NE né Né'), null, ['né'])[0]?.count).toBe(3)
  })

  it('compares with the previous period', () => {
    const [stat] = computeFillers(rows('tipo a b c'), rows('tipo a b c d e f g'), ['tipo'])
    expect([stat?.previousPer100, stat?.changePercent]).toEqual([12.5, 100])
  })

  it('has no change when the previous rate is zero', () => {
    const [stat] = computeFillers(rows('tipo a'), rows('a b'), ['tipo'])
    expect([stat?.previousPer100, stat?.changePercent]).toEqual([0, null])
  })

  it('has no previous rate without a previous period', () => {
    expect(computeFillers(rows('tipo'), null, ['tipo'])[0]?.previousPer100).toBeNull()
  })

  it('counts zero for a filler with no words in it', () => {
    expect(computeFillers(rows('a b c'), null, ['...'])[0]?.count).toBe(0)
  })

  it('sorts by count, then list order', () => {
    expect(computeFillers(rows('tipo tipo né'), null, ['aí', 'tipo', 'né']).map((stat) => stat.word)).toEqual(['tipo', 'né', 'aí'])
  })
})

describe('repeated phrases', () => {
  it('finds a phrase said three times and absorbs its parts', () => {
    expect(computePhrases(rows(...repeat('Quero ver o relatório final.', 3)))).toEqual([{ phrase: 'quero ver o relatório final', count: 3 }])
  })

  it('ignores phrases said fewer than three times', () => {
    expect(computePhrases(rows(...repeat('Quero ver o relatório final.', 2)))).toEqual([])
  })

  it('does not cross sentence boundaries', () => {
    expect(computePhrases(rows(...repeat('Vamos ver. Projeto novo agora', 3))).map((stat) => stat.phrase)).toEqual(['projeto novo agora'])
  })

  it('requires two words that are not stopwords', () => {
    expect(computePhrases(rows(...repeat('de que a gente', 3)))).toEqual([])
  })

  it('keeps a shorter phrase said more often on its own', () => {
    const result = computePhrases(rows(...repeat('Quero ver o relatório final.', 3), ...repeat('Quero ver o relatório.', 2)))
    expect(result).toEqual([
      { phrase: 'quero ver o relatório', count: 5 },
      { phrase: 'quero ver o relatório final', count: 3 }
    ])
  })

  it('shows the most frequent form', () => {
    const result = computePhrases(rows(...repeat('Relatório final pronto.', 2), 'relatorio final pronto.'))
    expect(result[0]?.phrase).toBe('relatório final pronto')
  })
})

describe('most used words', () => {
  it('ranks words without stopwords and single-word fillers', () => {
    expect(computeTopWords(rows('o projeto tipo projeto design design design'), ['tipo'])).toEqual([
      { word: 'design', count: 3 },
      { word: 'projeto', count: 2 }
    ])
  })

  it('skips numbers and single letters', () => {
    expect(computeTopWords(rows('x 2026 2026 casa'), [])).toEqual([{ word: 'casa', count: 1 }])
  })
})

describe('cleanup', () => {
  it('reports the share of words removed and which ones', () => {
    expect(computeCleanup([{ rawText: 'tipo eu acho que sim', finalText: 'Eu acho que sim.' }])).toEqual({
      removedPercent: 20,
      removedWords: [{ word: 'tipo', count: 1 }]
    })
  })

  it('counts only the extra copies of a word', () => {
    expect(computeCleanup([{ rawText: 'que que que bom', finalText: 'que bom' }]).removedWords).toEqual([{ word: 'que', count: 2 }])
  })

  it('has no percent without words', () => {
    expect(computeCleanup([]).removedPercent).toBeNull()
  })
})

describe('sentences', () => {
  it('averages words per sentence', () => {
    expect(computeSentences(rows('Um dois três. Quatro cinco.'))).toEqual({ averageWords: 2.5, longPercent: 0 })
  })

  it('reports the share of sentences over 30 words', () => {
    const long = `${Array.from({ length: 31 }, () => 'palavra').join(' ')}.`
    expect(computeSentences(rows(long, 'Curta.'))?.longPercent).toBe(50)
  })

  it('skips rows without sentence punctuation', () => {
    expect(computeSentences(rows('sem pontuação nenhuma aqui'))).toBeNull()
  })
})

describe('speech patterns', () => {
  it('counts raw words across rows and sentence breaks', () => {
    const patterns = computeSpeechPatterns(
      [
        { rawText: 'Tipo, eu acho. Sim!\nNovo', finalText: 'Eu acho. Sim!' },
        { rawText: 'mais duas', finalText: 'mais duas' }
      ],
      null,
      ['tipo']
    )
    expect(patterns.rawWords).toBe(7)
  })
})
