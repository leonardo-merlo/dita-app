import { describe, expect, it } from 'vitest'
import type { PracticeAttempt, VoiceMetrics } from '@shared/types'
import {
  attemptLabel,
  dayLabel,
  documentCounter,
  documentSize,
  documentsLine,
  formatScore,
  linkedSetsLabel,
  practicedLabel,
  setSubtitle,
  shortDate,
  structureSteps,
  targetLabel,
  timingLine,
  voiceLines,
  weakestLabel
} from './format-practice'

const VOICE: VoiceMetrics = { wordsPerMinute: 120, pauseCount: 1, longestPauseMs: 1000, silencePercent: 20, volumeVariationDb: 10 }
const EMPTY: VoiceMetrics = { wordsPerMinute: null, pauseCount: null, longestPauseMs: null, silencePercent: null, volumeVariationDb: null }

function attempt(overrides: Partial<PracticeAttempt>): PracticeAttempt {
  return {
    id: 1,
    questionId: 1,
    dictationId: null,
    createdAt: '2026-11-12T12:00:00.000Z',
    answerText: 'a',
    durationMs: 1000,
    voice: EMPTY,
    status: 'done',
    score: 72,
    feedback: null,
    model: null,
    error: null,
    comments: [],
    commenting: false,
    ...overrides
  }
}

describe('formatting scores', () => {
  it('shows a dash for a missing score', () => {
    expect([formatScore(null), formatScore(80)]).toEqual(['—', '80'])
  })

  it('counts the practiced questions', () => {
    expect(practicedLabel(4, 6)).toBe('4 of 6 practiced')
  })

  it('names the weakest criterion with its average', () => {
    expect(weakestLabel([{ key: 'persuasion', average: 11 }], 'persuasion')).toBe('Weakest: Persuasion and storytelling, 11/20')
  })

  it('shows no weakest criterion without averages', () => {
    expect(weakestLabel([], null)).toBeNull()
  })
})

describe('formatting a set and an attempt', () => {
  it('shows the kind and language of a set', () => {
    expect(setSubtitle({ kind: 'pitch', language: 'en' })).toBe('Sales pitch · English')
  })

  it('labels attempts by status', () => {
    expect([attemptLabel(attempt({})), attemptLabel(attempt({ status: 'scoring', score: null })), attemptLabel(attempt({ status: 'failed', score: null, error: 'Boom' }))]).toEqual([
      '72',
      'Scoring…',
      'Failed · Boom'
    ])
  })
})

describe('formatting the date of an attempt', () => {
  const iso = new Date(2026, 10, 12, 9, 30).toISOString()

  it('shows day and month in Portuguese', () => {
    expect(shortDate(iso, 'pt')).toBe('12/11')
  })

  it('shows month and day in English', () => {
    expect(shortDate(iso, 'en')).toBe('11/12')
  })
})

describe('formatting a day of the score chart', () => {
  it('shows the day in each language', () => {
    expect([dayLabel('2026-11-05', 'pt'), dayLabel('2026-11-05', 'en')]).toEqual(['05/11', '11/05'])
  })
})

describe('formatting voice metrics', () => {
  it('lists the voice metrics', () => {
    expect(voiceLines(VOICE)).toEqual([
      { label: 'Pace', value: '120 words per minute' },
      { label: 'Pauses over 0.6 s', value: '1' },
      { label: 'Longest pause', value: '1.0 s' },
      { label: 'Silence', value: '20%' },
      { label: 'Volume variation', value: '10 dB' }
    ])
  })

  it('lists nothing when the voice was not measured', () => {
    expect(voiceLines(EMPTY)).toEqual([])
  })
})

describe('formatting the target time', () => {
  it('labels no target and each target time', () => {
    expect([null, 30, 60, 90, 120, 180].map((seconds) => targetLabel(seconds))).toEqual(['No target', '30 s', '60 s', '90 s', '2 min', '3 min'])
  })

  it('compares the spoken time with the target', () => {
    expect(timingLine(160_000, 90)).toBe('You spoke 2:40 · target 1:30')
  })
})

describe('formatting the structure', () => {
  it('marks covered and missing steps with their names', () => {
    const structure = {
      framework: 'presentPastFuture' as const,
      why: 'w',
      steps: [
        { covered: true, tip: 'a' },
        { covered: false, tip: 'b' },
        { covered: true, tip: 'c' }
      ]
    }
    expect(structureSteps(structure).map((step) => `${step.mark} ${step.name}: ${step.tip}`)).toEqual(['✓ Present: a', '✗ Past: b', '✓ Future: c'])
  })
})

describe('formatting documents', () => {
  it('shows the size of a document', () => {
    expect(documentSize(12_400)).toBe('12,400 characters')
  })

  it('counts the characters against the limit', () => {
    expect(documentCounter(950)).toBe('950 / 10,000 characters')
  })

  it('lists the documents of a set or explains how to link them', () => {
    expect([documentsLine([{ id: 1, name: 'Résumé' }, { id: 2, name: 'Portfolio projects' }]), documentsLine([])]).toEqual([
      'Documents: Résumé, Portfolio projects',
      'No documents · Link them from Documents'
    ])
  })

  it('names the linked sets', () => {
    const sets = [
      { id: 1, name: 'Full Stack' },
      { id: 2, name: 'Pitch' }
    ]
    expect([linkedSetsLabel([2, 1], sets), linkedSetsLabel([], sets)]).toEqual(['Sets: Full Stack, Pitch', 'No sets'])
  })
})
