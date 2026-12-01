import { describe, expect, it } from 'vitest'
import type { PracticeDocument } from './types'
import {
  ADJUSTMENT_ACTIONS,
  ADJUSTMENT_LABELS,
  CRITERIA,
  documentLinkUpdates,
  FRAMEWORK_KEYS,
  FRAMEWORKS,
  isAdjustmentAction,
  isFrameworkKey,
  isPracticeKind,
  isPracticeLanguage,
  isTargetSeconds,
  isTextDocumentFile,
  MAX_CRITERION_SCORE
} from './practice'

describe('checking practice values', () => {
  it('accepts the two set kinds', () => {
    expect([isPracticeKind('interview'), isPracticeKind('pitch')]).toEqual([true, true])
  })

  it('rejects an unknown kind', () => {
    expect([isPracticeKind('meeting'), isPracticeKind(1)]).toEqual([false, false])
  })

  it('accepts the three languages and rejects others', () => {
    expect(['pt', 'en', 'es', 'fr'].map(isPracticeLanguage)).toEqual([true, true, true, false])
  })
})

describe('scoring scale', () => {
  it('adds five criteria of 20 up to 100', () => {
    expect(CRITERIA.length * MAX_CRITERION_SCORE).toBe(100)
  })
})

describe('answer structures', () => {
  it('gives each framework its steps', () => {
    expect(FRAMEWORK_KEYS.map((key) => FRAMEWORKS[key].steps.length)).toEqual([4, 3, 4, 4])
  })

  it('names the STAR steps in order', () => {
    expect(FRAMEWORKS.star.steps).toEqual(['Situation', 'Task', 'Action', 'Result'])
  })

  it('accepts the four frameworks and rejects others', () => {
    expect(['star', 'prep', 'aida', 3].map(isFrameworkKey)).toEqual([true, true, false, false])
  })
})

describe('adjustments', () => {
  it('accepts the four actions and rejects others', () => {
    expect(['keep', 'cut', 'add', 'replace', 'move'].map(isAdjustmentAction)).toEqual([true, true, true, true, false])
  })

  it('labels the four actions', () => {
    expect(ADJUSTMENT_ACTIONS.map((action) => ADJUSTMENT_LABELS[action])).toEqual(['Keep', 'Cut', 'Add', 'Replace'])
  })
})

describe('target times', () => {
  it('accepts only the offered target times', () => {
    expect([30, 60, 90, 120, 180, 45, '90', null].map(isTargetSeconds)).toEqual([true, true, true, true, true, false, false, false])
  })
})

describe('document files', () => {
  it('accepts .txt and .md files only', () => {
    expect(['cv.txt', 'notes.MD', 'cv.pdf', 'cv.txt.exe', 'txt'].map(isTextDocumentFile)).toEqual([true, true, false, false, false])
  })
})

describe('linking documents to a set', () => {
  const document = (id: number, setIds: number[]): PracticeDocument => ({ id, name: `Doc ${id}`, content: 'text', setIds, createdAt: '', updatedAt: '' })

  it('adds the set to a newly chosen document and keeps its other sets', () => {
    expect(documentLinkUpdates([document(1, [9])], 4, [1])).toEqual([{ id: 1, input: { name: 'Doc 1', content: 'text', setIds: [9, 4] } }])
  })

  it('removes the set from a document that is no longer chosen', () => {
    expect(documentLinkUpdates([document(1, [4, 9])], 4, [])).toEqual([{ id: 1, input: { name: 'Doc 1', content: 'text', setIds: [9] } }])
  })

  it('leaves unchanged documents alone', () => {
    expect(documentLinkUpdates([document(1, [4]), document(2, [])], 4, [1])).toEqual([])
  })
})
