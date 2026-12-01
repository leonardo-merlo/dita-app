import { describe, expect, it } from 'vitest'
import { dailyValues, measureFocus, textsBetween } from './focus-metrics'

const TIPO = { kind: 'expression' as const, expression: 'tipo' }

describe('measuring a focus metric', () => {
  it('counts an expression per 100 raw words', () => {
    expect(measureFocus(TIPO, ['tipo um dois tipo', 'três quatro cinco seis'])).toBe(25)
  })

  it('matches multi-word expressions ignoring case', () => {
    expect(measureFocus({ kind: 'expression', expression: 'Na Verdade' }, ['na verdade eu acho na verdade'])).toBe(33.3)
  })

  it('matches expressions ignoring accents', () => {
    expect(measureFocus({ kind: 'expression', expression: 'Então' }, ['entao eu fui. ENTÃO voltei'])).toBe(40)
  })

  it('averages sentence length only in punctuated rows', () => {
    expect(measureFocus({ kind: 'averageSentence', expression: null }, ['Um dois três. Quatro cinco.', 'sem pontuação aqui'])).toBe(2.5)
  })

  it('gives the percent of sentences over 30 words', () => {
    const long = `${Array.from({ length: 31 }, () => 'palavra').join(' ')}.`
    expect(measureFocus({ kind: 'longSentences', expression: null }, [`${long} Curta frase aqui.`])).toBe(50)
  })

  it('returns null without words', () => {
    expect(measureFocus(TIPO, [])).toBeNull()
  })
})

describe('selecting texts in a window', () => {
  it('keeps rows from the start up to, not including, the end', () => {
    const rows = [
      { createdAt: '2026-11-10T00:00:00.000Z', rawText: 'a' },
      { createdAt: '2026-11-11T00:00:00.000Z', rawText: 'b' }
    ]
    expect(textsBetween(rows, '2026-11-10T00:00:00.000Z', '2026-11-11T00:00:00.000Z')).toEqual(['a'])
  })
})

describe('computing values per day', () => {
  const start = new Date(2026, 10, 11, 15)
  const end = new Date(start.getTime() + 7 * 86_400_000)
  const now = new Date(2026, 10, 13, 10)
  const rows = [
    { createdAt: new Date(2026, 10, 11, 16).toISOString(), rawText: 'tipo um' },
    { createdAt: new Date(2026, 10, 13, 9).toISOString(), rawText: 'um dois três quatro' }
  ]
  const days = dailyValues(TIPO, rows, start.toISOString(), end.toISOString(), now)

  it('covers every local day from the start day to the end day', () => {
    expect(days.map((day) => day.date)).toEqual(['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17', '2026-11-18'])
  })

  it('measures each past day and leaves empty days null', () => {
    expect(days.slice(0, 3).map((day) => day.value)).toEqual([50, null, 0])
  })

  it('marks days after today as future without a value', () => {
    expect(days[3]).toEqual({ date: '2026-11-14', value: null, future: true })
  })
})
