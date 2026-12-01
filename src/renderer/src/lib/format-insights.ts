import { INSIGHTS_PERIOD_LABELS } from '@shared/insights'
import { LOCALES, type Language } from '@shared/language'
import type { InsightsPeriod, PeakTime } from '@shared/types'

const WEEKDAYS: Record<Language, string[]> = {
  en: ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'],
  pt: ['às segundas', 'às terças', 'às quartas', 'às quintas', 'às sextas', 'aos sábados', 'aos domingos']
}

export const PERIOD_LABELS: Record<Language, Record<InsightsPeriod, string>> = {
  en: INSIGHTS_PERIOD_LABELS,
  pt: { '7d': '7 dias', '30d': '30 dias', '12m': '12 meses', all: 'Todo o período' }
}

export function formatNumber(value: number, language: Language = 'en'): string {
  return Math.round(value).toLocaleString(LOCALES[language])
}

export function formatMinutes(minutes: number, language: Language = 'en'): string {
  return minutes < 10 ? minutes.toLocaleString(LOCALES[language], { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : formatNumber(minutes, language)
}

export function formatSaved(minutes: number): string {
  const total = Math.round(minutes)
  const hours = Math.floor(total / 60)
  return hours > 0 ? `${hours} h ${total % 60} min` : `${total} min`
}

export function formatChange(changePercent: number | null, period: InsightsPeriod, language: Language = 'en'): string | null {
  if (changePercent === null || period === 'all') return null
  const sign = changePercent < 0 ? '−' : '+'
  const previous = language === 'pt' ? 'vs. os' : 'vs previous'
  const suffix = language === 'pt' ? ' anteriores' : ''
  return `${sign}${Math.abs(changePercent)}% ${previous} ${PERIOD_LABELS[language][period]}${suffix}`
}

export function formatRate(per100: number, language: Language = 'en'): string {
  const rate = per100.toLocaleString(LOCALES[language], { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return language === 'pt' ? `${rate} a cada 100 palavras` : `${rate} per 100 words`
}

export function formatPeak(peak: PeakTime, language: Language = 'en'): string {
  const hour = `${String(peak.hour).padStart(2, '0')}:00`
  const weekday = WEEKDAYS[language][peak.weekday] ?? ''
  return language === 'pt' ? `Você mais dita ${weekday} por volta das ${hour}` : `You dictate most on ${weekday} around ${hour}`
}
