import type { AdjustmentAction, CriterionKey, FrameworkKey, PracticeDocument, PracticeDocumentInput, PracticeKind, PracticeLanguage } from './types'

export const PRACTICE_KINDS: readonly PracticeKind[] = ['interview', 'pitch']
export const PRACTICE_LANGUAGES: readonly PracticeLanguage[] = ['pt', 'en', 'es']
export const CRITERIA: readonly CriterionKey[] = ['clarity', 'persuasion', 'wording', 'relevance', 'delivery']

export const CRITERION_LABELS: Record<CriterionKey, string> = {
  clarity: 'Clarity and concision',
  persuasion: 'Persuasion and storytelling',
  wording: 'Word quality',
  relevance: 'Relevance',
  delivery: 'Delivery'
}

export const KIND_LABELS: Record<PracticeKind, string> = { interview: 'Interview', pitch: 'Sales pitch' }
export const LANGUAGE_LABELS: Record<PracticeLanguage, string> = { pt: 'Portuguese', en: 'English', es: 'Spanish' }

export interface FrameworkInfo {
  name: string
  steps: readonly string[]
}

export const FRAMEWORK_KEYS: readonly FrameworkKey[] = ['star', 'presentPastFuture', 'painSolutionProofNext', 'prep']

export const FRAMEWORKS: Record<FrameworkKey, FrameworkInfo> = {
  star: { name: 'STAR', steps: ['Situation', 'Task', 'Action', 'Result'] },
  presentPastFuture: { name: 'Present, past, future', steps: ['Present', 'Past', 'Future'] },
  painSolutionProofNext: { name: 'Pain, solution, proof, next step', steps: ['Pain', 'Solution', 'Proof', 'Next step'] },
  prep: { name: 'Point, reason, example, point', steps: ['Point', 'Reason', 'Example', 'Point'] }
}

export const ADJUSTMENT_ACTIONS: readonly AdjustmentAction[] = ['keep', 'cut', 'add', 'replace']
export const ADJUSTMENT_LABELS: Record<AdjustmentAction, string> = { keep: 'Keep', cut: 'Cut', add: 'Add', replace: 'Replace' }

export const TARGET_SECONDS: readonly number[] = [30, 60, 90, 120, 180]
export const MIN_TIMING_SECONDS = 15
export const MAX_TIMING_SECONDS = 600

export const MAX_CRITERION_SCORE = 20
export const MAX_SET_NAME = 80
export const MAX_CONTEXT = 2_000
export const MAX_EVALUATOR_INSTRUCTIONS = 4_000
export const MAX_QUESTION = 500
export const MAX_QUESTIONS_PER_SET = 50
export const MIN_ANSWER_WORDS = 5
export const ARM_TIMEOUT_MS = 600_000
export const SCORE_WINDOW = 3
export const EVOLUTION_DAYS = 20
export const MIN_EVOLUTION_DAYS = 2

export const MAX_DOCUMENTS = 20
export const MAX_DOCUMENT_NAME = 80
export const MAX_DOCUMENT = 10_000
export const MAX_SET_DOCUMENTS = 15_000
export const ONLY_TEXT_FILES_MESSAGE = 'Only .txt and .md files can be loaded'

export function isPracticeKind(value: unknown): value is PracticeKind {
  return typeof value === 'string' && (PRACTICE_KINDS as readonly string[]).includes(value)
}

export function isPracticeLanguage(value: unknown): value is PracticeLanguage {
  return typeof value === 'string' && (PRACTICE_LANGUAGES as readonly string[]).includes(value)
}

export function isFrameworkKey(value: unknown): value is FrameworkKey {
  return typeof value === 'string' && (FRAMEWORK_KEYS as readonly string[]).includes(value)
}

export function isAdjustmentAction(value: unknown): value is AdjustmentAction {
  return typeof value === 'string' && (ADJUSTMENT_ACTIONS as readonly string[]).includes(value)
}

export function isTargetSeconds(value: unknown): value is number {
  return typeof value === 'number' && TARGET_SECONDS.includes(value)
}

export function isTextDocumentFile(name: string): boolean {
  return /\.(txt|md)$/i.test(name)
}

export interface DocumentLinkUpdate {
  id: number
  input: PracticeDocumentInput
}

/** The document updates that make exactly the chosen documents feed the set, leaving their other sets as they are. */
export function documentLinkUpdates(documents: readonly PracticeDocument[], setId: number, chosenIds: readonly number[]): DocumentLinkUpdate[] {
  return documents.flatMap((document) => {
    const linked = document.setIds.includes(setId)
    const chosen = chosenIds.includes(document.id)
    if (linked === chosen) return []
    const setIds = chosen ? [...document.setIds, setId] : document.setIds.filter((id) => id !== setId)
    return [{ id: document.id, input: { name: document.name, content: document.content, setIds } }]
  })
}
