import { LOCALES, type Language } from '@shared/language'
import type { WisprHistoryPreview, WisprImportResult } from '@shared/types'

type Noun = 'word' | 'snippet' | 'transform' | 'dictation'

const NOUNS: Record<Language, Record<Noun, [string, string]>> = {
  en: { word: ['word', 'words'], snippet: ['snippet', 'snippets'], transform: ['transform', 'transforms'], dictation: ['dictation', 'dictations'] },
  pt: {
    word: ['palavra', 'palavras'],
    snippet: ['atalho de texto', 'atalhos de texto'],
    transform: ['transformação', 'transformações'],
    dictation: ['ditado', 'ditados']
  }
}

function count(amount: number, noun: Noun, language: Language): string {
  const [singular, plural] = NOUNS[language][noun]
  return `${amount} ${amount === 1 ? singular : plural}`
}

export function formatImportResult(result: WisprImportResult, language: Language = 'en'): string {
  const parts = [count(result.words, 'word', language), count(result.snippets, 'snippet', language)]
  if (result.transforms > 0) parts.push(count(result.transforms, 'transform', language))
  if (result.history > 0) parts.push(count(result.history, 'dictation', language))
  if (result.style) parts.push(language === 'pt' ? 'seu estilo' : 'your style')
  const last = parts.pop()
  return language === 'pt' ? `Importados: ${parts.join(', ')} e ${last}.` : `Imported ${parts.join(', ')} and ${last}.`
}

export function formatHistoryDetail(history: WisprHistoryPreview, language: Language = 'en'): string {
  const month = new Intl.DateTimeFormat(LOCALES[language], { month: 'short', year: 'numeric' })
  const parts: string[] = []
  if (history.firstAt !== null && history.lastAt !== null) {
    const first = month.format(new Date(history.firstAt))
    const last = month.format(new Date(history.lastAt))
    parts.push(first === last ? first : `${first} – ${last}`)
  }
  if (language === 'pt') parts.push(`${history.importedCount} já importados`, `${history.skippedCount} ignorados`)
  else parts.push(`${history.importedCount} already imported`, `${history.skippedCount} skipped`)
  return parts.join(' · ')
}

export function formatHistoryLabel(history: WisprHistoryPreview, language: Language = 'en'): string {
  return count(history.newCount, 'dictation', language)
}
