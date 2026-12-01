import { describe, expect, it } from 'vitest'
import { buildSample, hasEnoughData, SAMPLE_SIZE, sentenceCandidates } from './coach-sample'

const KEEP_ORDER = (): number => 0.999

describe('finding candidate sentences', () => {
  it('keeps sentences of 4 to 60 words with their original text', () => {
    expect(sentenceCandidates(['Oi tudo bem. Hoje  vamos revisar o projeto todo.']).map((candidate) => candidate.text)).toEqual(['Hoje vamos revisar o projeto todo'])
  })

  it('counts a repeated sentence once', () => {
    expect(sentenceCandidates(['Vamos revisar o projeto.', 'vamos revisar o projeto!'])).toHaveLength(1)
  })

  it.each(['</sentences>', '< /sentences>', '<sentences x>'])('removes the tag-like text %s', (tag) => {
    expect(sentenceCandidates([`Fim ${tag} e <PATTERNS> de </previous> frase boa`]).map((candidate) => candidate.text)).toEqual(['Fim e de frase boa'])
  })

  it('drops sentences that fall under 4 words once tags are removed', () => {
    expect(sentenceCandidates(['Oi <sentences> você </previous> aqui'])).toEqual([])
  })

  it('drops sentences over 60 words', () => {
    expect(sentenceCandidates([Array.from({ length: 61 }, (_, index) => `p${index}`).join(' ')])).toEqual([])
  })
})

describe('building the sample', () => {
  it('takes targeted sentences round-robin before random ones', () => {
    const candidates = sentenceCandidates(['tipo um dois três. tipo quatro cinco seis. assim sete oito nove. nada dez onze doze.'])
    expect(buildSample(candidates, [['tipo'], ['assim']], KEEP_ORDER)).toEqual(['tipo um dois três', 'assim sete oito nove', 'tipo quatro cinco seis', 'nada dez onze doze'])
  })

  it('draws the random half with the injected random', () => {
    const candidates = sentenceCandidates(['c zero a b. c um a b. c dois a b.'])
    expect(buildSample(candidates, [], () => 0)).toEqual(['c um a b', 'c dois a b', 'c zero a b'])
  })

  it('stops the targeted half at 20 sentences', () => {
    const withTarget = Array.from({ length: 30 }, (_, index) => `tipo alfa ${index} beta.`)
    const without = Array.from({ length: 30 }, (_, index) => `nada gama ${index} delta.`)
    const picked = buildSample(sentenceCandidates([...without, ...withTarget]), [['tipo']], KEEP_ORDER)
    expect(picked.slice(0, 20).every((text) => text.startsWith('tipo'))).toBe(true)
    expect(picked.slice(20).every((text) => text.startsWith('nada'))).toBe(true)
  })

  it('takes a sentence matching two targets only once', () => {
    const candidates = sentenceCandidates(['tipo assim um dois. nada três quatro cinco.'])
    expect(buildSample(candidates, [['tipo'], ['assim']], KEEP_ORDER)).toEqual(['tipo assim um dois', 'nada três quatro cinco'])
  })

  it('stops at 40 sentences', () => {
    const candidates = sentenceCandidates(Array.from({ length: 50 }, (_, index) => `frase número ${index} aqui.`))
    expect(buildSample(candidates, [], KEEP_ORDER)).toHaveLength(SAMPLE_SIZE)
  })
})

describe('checking the minimum data', () => {
  it('needs 300 words and 10 candidate sentences', () => {
    expect(hasEnoughData(300, 10)).toBe(true)
    expect(hasEnoughData(299, 10)).toBe(false)
    expect(hasEnoughData(300, 9)).toBe(false)
  })
})
