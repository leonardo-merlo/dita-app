import type { Language } from '@shared/language'
import type { HeatmapDay } from '@shared/types'

const MONTHS: Record<Language, string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  pt: ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
}
const MIN_FIRST_LABEL_COLUMNS = 3

export interface MonthLabel {
  column: number
  label: string
}

function monthOf(date: string): number {
  return Number(date.slice(5, 7)) - 1
}

export function heatmapMonthLabels(days: HeatmapDay[], language: Language = 'en'): MonthLabel[] {
  const labels: MonthLabel[] = []
  let previous = -1
  for (let column = 0; column * 7 < days.length; column++) {
    const monday = days[column * 7]
    if (!monday) break
    const month = monthOf(monday.date)
    if (month !== previous) labels.push({ column, label: MONTHS[language][month] ?? '' })
    previous = month
  }
  const [first, second] = labels
  if (first && second && second.column - first.column < MIN_FIRST_LABEL_COLUMNS) labels.shift()
  return labels
}
