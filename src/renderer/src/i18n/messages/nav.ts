import type { Translations } from '../translations'

const en = {
  dictation: 'Dictation',
  notetaker: 'Transcriber',
  insights: 'Insights',
  coach: 'Analysis',
  practice: 'Practice',
  dictionary: 'Dictionary',
  snippets: 'Snippets',
  transforms: 'Transforms',
  settings: 'Settings',
  dictationGroup: 'Dictation',
  growthGroup: 'Growth',
  mainNavigation: 'Main navigation',
  theme: 'Theme',
  darkTheme: 'Dark',
  lightTheme: 'Light',
  language: 'Language'
}

export const nav: Translations<typeof en> = {
  en,
  pt: {
    dictation: 'Ditado',
    notetaker: 'Transcritor',
    insights: 'Insights',
    coach: 'Análises',
    practice: 'Prática',
    dictionary: 'Dicionário',
    snippets: 'Atalhos de texto',
    transforms: 'Transformações',
    settings: 'Configurações',
    dictationGroup: 'Ditado',
    growthGroup: 'Evolução',
    mainNavigation: 'Navegação principal',
    theme: 'Tema',
    darkTheme: 'Escuro',
    lightTheme: 'Claro',
    language: 'Idioma'
  }
}
