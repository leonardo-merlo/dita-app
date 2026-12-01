import { FRAMEWORKS, isAdjustmentAction, isFrameworkKey, MAX_TIMING_SECONDS, MIN_TIMING_SECONDS } from '@shared/practice'
import type { PracticeAdjustment, PracticeDirection, PracticeStructure, PracticeTiming, StructureStep } from '@shared/types'
import { clipTextOf, isObject, listOf, notNull } from './answer-fields'

const MAX_MISSING = 4
const MAX_ADJUSTMENTS = 5
const MAX_SELF_QUESTIONS = 4

function stepOf(value: unknown): StructureStep | null {
  if (!isObject(value)) return null
  const covered = value['covered']
  const tip = clipTextOf(value['tip'], 200)
  return typeof covered === 'boolean' && tip !== null ? { covered, tip } : null
}

function structureOf(value: unknown): PracticeStructure | null {
  if (!isObject(value)) return null
  const framework = value['framework']
  const why = clipTextOf(value['why'], 300)
  if (!isFrameworkKey(framework) || why === null) return null
  const items = listOf(value['steps'])
  const steps = items.map(stepOf).filter(notNull)
  return items.length === FRAMEWORKS[framework].steps.length && steps.length === items.length ? { framework, why, steps } : null
}

function adjustmentOf(value: unknown): PracticeAdjustment | null {
  if (!isObject(value)) return null
  const action = value['action']
  const text = clipTextOf(value['text'], 300)
  const why = clipTextOf(value['why'], 300)
  return isAdjustmentAction(action) && text !== null && why !== null ? { action, text, why } : null
}

// The model sometimes wraps the adjustments list as { items: [...] }.
function itemsOf(value: unknown): unknown {
  return isObject(value) ? value['items'] : value
}

function isTimingTarget(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_TIMING_SECONDS && value <= MAX_TIMING_SECONDS
}

function timingOf(value: unknown, questionTarget: number | null): PracticeTiming | null {
  if (!isObject(value)) return null
  const advice = clipTextOf(value['advice'], 300)
  if (advice === null) return null
  if (questionTarget !== null) return { targetSeconds: questionTarget, advice }
  const target = value['targetSeconds']
  return isTimingTarget(target) ? { targetSeconds: target, advice } : null
}

function textsOf(value: unknown, max: number, limit: number): string[] {
  return listOf(value)
    .map((item) => clipTextOf(item, max))
    .filter(notNull)
    .slice(0, limit)
}

export function parseDirection(raw: unknown, questionTarget: number | null): PracticeDirection | null {
  if (!isObject(raw)) return null
  const direction: PracticeDirection = {
    structure: structureOf(raw['structure']),
    missing: textsOf(raw['missing'], 300, MAX_MISSING),
    adjustments: listOf(itemsOf(raw['adjustments'])).map(adjustmentOf).filter(notNull).slice(0, MAX_ADJUSTMENTS),
    selfQuestions: textsOf(raw['selfQuestions'], 200, MAX_SELF_QUESTIONS),
    timing: timingOf(raw['timing'], questionTarget)
  }
  const empty =
    direction.structure === null &&
    direction.missing.length === 0 &&
    direction.adjustments.length === 0 &&
    direction.selfQuestions.length === 0 &&
    direction.timing === null
  return empty ? null : direction
}
