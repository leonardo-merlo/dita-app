import { LOCALES, type Language } from '@shared/language'
import type { CoachStats, FocusKind, FocusProgress } from '@shared/types'

const TEXT = {
  en: {
    per100: 'per 100 words',
    perSentence: 'words per sentence',
    longSentences: '% long sentences',
    usesOf: (expression: string) => `Uses of “${expression}” per 100 words`,
    averageWords: 'Average words per sentence',
    percentLong: 'Percent of sentences over 30 words',
    nothingToMeasure: 'Nothing to measure during this focus',
    targetMet: 'Target met',
    targetMissed: 'Target missed',
    fillerPer100: 'Filler words per 100 words',
    averageSentence: 'Average sentence',
    words: ' words',
    over30: 'Sentences over 30 words'
  },
  pt: {
    per100: 'a cada 100 palavras',
    perSentence: 'palavras por frase',
    longSentences: '% de frases longas',
    usesOf: (expression: string) => `Usos de “${expression}” a cada 100 palavras`,
    averageWords: 'Média de palavras por frase',
    percentLong: 'Porcentagem de frases com mais de 30 palavras',
    nothingToMeasure: 'Nada para medir durante este foco',
    targetMet: 'Meta batida',
    targetMissed: 'Meta não batida',
    fillerPer100: 'Vícios de linguagem a cada 100 palavras',
    averageSentence: 'Frase média',
    words: ' palavras',
    over30: 'Frases com mais de 30 palavras'
  }
} satisfies Record<Language, unknown>

function decimal(value: number, language: Language): string {
  return value.toLocaleString(LOCALES[language], { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false })
}

export function formatFocusValue(kind: FocusKind, value: number | null, language: Language = 'en'): string {
  if (value === null) return '—'
  const shown = decimal(value, language)
  const text = TEXT[language]
  if (kind === 'expression') return `${shown} ${text.per100}`
  if (kind === 'averageSentence') return `${shown} ${text.perSentence}`
  return `${shown}${text.longSentences}`
}

export function focusMetricLabel(kind: FocusKind, expression: string | null, language: Language = 'en'): string {
  const text = TEXT[language]
  if (kind === 'expression') return text.usesOf(expression ?? '')
  if (kind === 'averageSentence') return text.averageWords
  return text.percentLong
}

export function focusResult(progress: FocusProgress, language: Language = 'en'): string | null {
  const { focus, targetValue } = progress
  const text = TEXT[language]
  if (focus.status !== 'done') return null
  if (focus.finalValue === null) return text.nothingToMeasure
  if (targetValue === null) return `${formatFocusValue(focus.kind, focus.baseline, language)} → ${formatFocusValue(focus.kind, focus.finalValue, language)}`
  const verdict = focus.finalValue <= targetValue ? text.targetMet : text.targetMissed
  return `${verdict} · ${decimal(focus.baseline, language)} → ${formatFocusValue(focus.kind, focus.finalValue, language)}`
}

function pair(previous: number | null, current: number | null, suffix: string, language: Language): string {
  const shown = (value: number | null, unit: string): string => (value === null ? '—' : `${decimal(value, language)}${unit}`)
  return `${shown(previous, '')} → ${shown(current, suffix)}`
}

export function compareStats(previous: CoachStats, current: CoachStats, language: Language = 'en'): Array<{ label: string; value: string }> {
  const text = TEXT[language]
  return [
    { label: text.fillerPer100, value: pair(previous.fillerPer100, current.fillerPer100, '', language) },
    { label: text.averageSentence, value: pair(previous.averageSentence, current.averageSentence, text.words, language) },
    { label: text.over30, value: pair(previous.longPercent, current.longPercent, '%', language) }
  ]
}

export function formatReviewDate(iso: string, language: Language = 'en'): string {
  return new Date(iso).toLocaleDateString(LOCALES[language], { month: 'short', day: 'numeric', year: 'numeric' })
}

export function formatUpdatedAt(iso: string, language: Language = 'en'): { date: string; time: string } {
  const date = new Date(iso)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  if (language === 'pt') return { date: `${day}/${month}`, time: `${String(date.getHours()).padStart(2, '0')}:${minutes}` }
  const hours = date.getHours() % 12 === 0 ? 12 : date.getHours() % 12
  return { date: `${month}/${day}`, time: `${hours}:${minutes} ${date.getHours() < 12 ? 'AM' : 'PM'}` }
}

export function localDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

export function formatDayLabel(dateKey: string, language: Language = 'en'): string {
  const [year, month, day] = dateKey.split('-').map(Number)
  return new Date(year ?? 0, (month ?? 1) - 1, day ?? 1).toLocaleDateString(LOCALES[language], { weekday: 'short' })
}

export function firstLine(text: string, max = 80): string {
  const line = text.split('\n')[0]?.trim() ?? ''
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}
