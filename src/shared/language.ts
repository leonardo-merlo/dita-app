import type { InterfaceLanguage } from './types'

export type Language = 'pt' | 'en'

export function resolveLanguage(preference: InterfaceLanguage, systemLocale: string): Language {
  if (preference !== 'auto') return preference
  return systemLocale.toLowerCase().startsWith('pt') ? 'pt' : 'en'
}

export const LOCALES: Record<Language, string> = { pt: 'pt-BR', en: 'en-US' }
