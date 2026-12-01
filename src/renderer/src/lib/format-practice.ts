import { ADJUSTMENT_LABELS, CRITERION_LABELS, FRAMEWORKS, KIND_LABELS, LANGUAGE_LABELS, MAX_DOCUMENT, type FrameworkInfo } from '@shared/practice'
import { LOCALES, type Language } from '@shared/language'
import type {
  AdjustmentAction,
  CriterionAverage,
  CriterionKey,
  FrameworkKey,
  PracticeAttempt,
  PracticeDocumentRef,
  PracticeKind,
  PracticeLanguage,
  PracticeSet,
  PracticeStructure,
  VoiceMetrics
} from '@shared/types'
import { formatDuration } from './format-duration'

interface PracticeLabels {
  criteria: Record<CriterionKey, string>
  kinds: Record<PracticeKind, string>
  languages: Record<PracticeLanguage, string>
  frameworks: Record<FrameworkKey, FrameworkInfo>
  adjustments: Record<AdjustmentAction, string>
}

export const PRACTICE_LABELS: Record<Language, PracticeLabels> = {
  en: { criteria: CRITERION_LABELS, kinds: KIND_LABELS, languages: LANGUAGE_LABELS, frameworks: FRAMEWORKS, adjustments: ADJUSTMENT_LABELS },
  pt: {
    criteria: {
      clarity: 'Clareza e concisão',
      persuasion: 'Persuasão e storytelling',
      wording: 'Qualidade das palavras',
      relevance: 'Relevância',
      delivery: 'Entrega'
    },
    kinds: { interview: 'Entrevista', pitch: 'Pitch de vendas' },
    languages: { pt: 'Português', en: 'Inglês', es: 'Espanhol' },
    frameworks: {
      star: { name: 'STAR', steps: ['Situação', 'Tarefa', 'Ação', 'Resultado'] },
      presentPastFuture: { name: 'Presente, passado, futuro', steps: ['Presente', 'Passado', 'Futuro'] },
      painSolutionProofNext: { name: 'Dor, solução, prova, próximo passo', steps: ['Dor', 'Solução', 'Prova', 'Próximo passo'] },
      prep: { name: 'Ponto, motivo, exemplo, ponto', steps: ['Ponto', 'Motivo', 'Exemplo', 'Ponto'] }
    },
    adjustments: { keep: 'Manter', cut: 'Cortar', add: 'Acrescentar', replace: 'Trocar' }
  }
}

function count(value: number, language: Language): string {
  return value.toLocaleString(LOCALES[language])
}

export function formatScore(score: number | null): string {
  return score === null ? '—' : String(score)
}

export function shortDate(iso: string, language: Language = 'en'): string {
  const date = new Date(iso)
  const day = String(date.getDate()).padStart(2, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  return language === 'pt' ? `${day}/${month}` : `${month}/${day}`
}

export function dayLabel(dayKey: string, language: Language = 'en'): string {
  const [, month = '', day = ''] = dayKey.split('-')
  return language === 'pt' ? `${day}/${month}` : `${month}/${day}`
}

export function practicedLabel(practiced: number, total: number, language: Language = 'en'): string {
  return language === 'pt' ? `${practiced} de ${total} treinadas` : `${practiced} of ${total} practiced`
}

export function weakestLabel(criteria: CriterionAverage[], weakest: CriterionKey | null, language: Language = 'en'): string | null {
  const item = criteria.find((criterion) => criterion.key === weakest)
  if (item === undefined) return null
  const label = PRACTICE_LABELS[language].criteria[item.key]
  return language === 'pt' ? `Ponto mais fraco: ${label}, ${item.average}/20` : `Weakest: ${label}, ${item.average}/20`
}

export function setSubtitle(set: Pick<PracticeSet, 'kind' | 'language'>, language: Language = 'en'): string {
  const labels = PRACTICE_LABELS[language]
  return `${labels.kinds[set.kind]} · ${labels.languages[set.language]}`
}

export function attemptLabel(attempt: PracticeAttempt, language: Language = 'en'): string {
  if (attempt.status === 'scoring') return language === 'pt' ? 'Avaliando…' : 'Scoring…'
  if (attempt.status === 'failed') return `${language === 'pt' ? 'Falhou' : 'Failed'} · ${attempt.error ?? ''}`
  return formatScore(attempt.score)
}

export function voiceLines(voice: VoiceMetrics, language: Language = 'en'): Array<{ label: string; value: string }> {
  if (voice.wordsPerMinute === null) return []
  const pt = language === 'pt'
  const longest = ((voice.longestPauseMs ?? 0) / 1000).toLocaleString(LOCALES[language], { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  return [
    { label: pt ? 'Ritmo' : 'Pace', value: `${voice.wordsPerMinute} ${pt ? 'palavras por minuto' : 'words per minute'}` },
    { label: pt ? 'Pausas acima de 0,6 s' : 'Pauses over 0.6 s', value: String(voice.pauseCount ?? 0) },
    { label: pt ? 'Pausa mais longa' : 'Longest pause', value: `${longest} s` },
    { label: pt ? 'Silêncio' : 'Silence', value: `${voice.silencePercent ?? 0}%` },
    { label: pt ? 'Variação de volume' : 'Volume variation', value: `${voice.volumeVariationDb ?? 0} dB` }
  ]
}

export function targetLabel(seconds: number | null, language: Language = 'en'): string {
  if (seconds === null) return language === 'pt' ? 'Sem meta' : 'No target'
  return seconds < 120 ? `${seconds} s` : `${seconds / 60} min`
}

export function timingLine(durationMs: number, targetSeconds: number, language: Language = 'en'): string {
  const spoken = formatDuration(durationMs)
  const target = formatDuration(targetSeconds * 1000)
  return language === 'pt' ? `Você falou ${spoken} · meta ${target}` : `You spoke ${spoken} · target ${target}`
}

export interface StepLine {
  name: string
  mark: string
  covered: boolean
  tip: string
}

export function structureSteps(structure: PracticeStructure, language: Language = 'en'): StepLine[] {
  const names = PRACTICE_LABELS[language].frameworks[structure.framework].steps
  return structure.steps.map((step, index) => ({ name: names[index] ?? '', mark: step.covered ? '✓' : '✗', covered: step.covered, tip: step.tip }))
}

export function documentSize(length: number, language: Language = 'en'): string {
  return `${count(length, language)} ${language === 'pt' ? 'caracteres' : 'characters'}`
}

export function documentCounter(length: number, language: Language = 'en'): string {
  return `${count(length, language)} / ${count(MAX_DOCUMENT, language)} ${language === 'pt' ? 'caracteres' : 'characters'}`
}

export function documentTooLong(length: number, language: Language = 'en'): string {
  return language === 'pt'
    ? `Este arquivo tem ${count(length, language)} caracteres; o limite é ${count(MAX_DOCUMENT, language)}`
    : `This file has ${count(length, language)} characters; the limit is ${count(MAX_DOCUMENT, language)}`
}

export function documentsLine(documents: PracticeDocumentRef[], language: Language = 'en'): string {
  const names = documents.map((document) => document.name).join(', ')
  if (language === 'pt') return documents.length === 0 ? 'Nenhum documento · Vincule em Documentos' : `Documentos: ${names}`
  return documents.length === 0 ? 'No documents · Link them from Documents' : `Documents: ${names}`
}

export function linkedSetsLabel(setIds: number[], sets: Array<Pick<PracticeSet, 'id' | 'name'>>, language: Language = 'en'): string {
  const names = sets.filter((set) => setIds.includes(set.id)).map((set) => set.name)
  if (language === 'pt') return names.length === 0 ? 'Nenhum conjunto' : `Conjuntos: ${names.join(', ')}`
  return names.length === 0 ? 'No sets' : `Sets: ${names.join(', ')}`
}
