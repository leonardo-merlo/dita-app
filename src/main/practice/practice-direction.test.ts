import { describe, expect, it } from 'vitest'
import { parseDirection } from './practice-direction'

const STEPS = [
  { covered: true, tip: ' Good context. ' },
  { covered: false, tip: 'Say what you had to do.' },
  { covered: true, tip: 'Clear actions.' },
  { covered: false, tip: 'End with a number.' }
]

function raw(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    structure: { framework: 'star', why: 'It asks about your past.', steps: STEPS },
    missing: ['The hiring project.'],
    adjustments: [{ action: 'cut', text: 'então tipo assim', why: 'Filler words.' }],
    selfQuestions: ['What number proved it worked?'],
    timing: { targetSeconds: 60, advice: 'Cut the introduction.' },
    ...overrides
  }
}

function adjustment(action: string): Record<string, unknown> {
  return { action, text: 'texto', why: 'Motivo.' }
}

describe('parsing a valid direction', () => {
  it('keeps every part and trims the text', () => {
    expect(parseDirection(raw(), null)).toEqual({
      structure: {
        framework: 'star',
        why: 'It asks about your past.',
        steps: [
          { covered: true, tip: 'Good context.' },
          { covered: false, tip: 'Say what you had to do.' },
          { covered: true, tip: 'Clear actions.' },
          { covered: false, tip: 'End with a number.' }
        ]
      },
      missing: ['The hiring project.'],
      adjustments: [{ action: 'cut', text: 'então tipo assim', why: 'Filler words.' }],
      selfQuestions: ['What number proved it worked?'],
      timing: { targetSeconds: 60, advice: 'Cut the introduction.' }
    })
  })

  it('accepts a framework with three steps', () => {
    const structure = { framework: 'presentPastFuture', why: 'Introduce yourself.', steps: STEPS.slice(0, 3) }
    expect(parseDirection(raw({ structure }), null)?.structure?.framework).toBe('presentPastFuture')
  })
})

describe('checking the structure', () => {
  it('drops a structure with an unknown framework', () => {
    expect(parseDirection(raw({ structure: { framework: 'aida', why: 'x', steps: STEPS } }), null)?.structure).toBeNull()
  })

  it('drops a structure with the wrong number of steps', () => {
    expect(parseDirection(raw({ structure: { framework: 'star', why: 'x', steps: STEPS.slice(0, 3) } }), null)?.structure).toBeNull()
  })

  it('drops a structure with an invalid step', () => {
    const steps = [...STEPS.slice(0, 3), { covered: 'yes', tip: 'x' }]
    expect(parseDirection(raw({ structure: { framework: 'star', why: 'x', steps } }), null)?.structure).toBeNull()
  })

  it('drops a structure without a reason', () => {
    expect(parseDirection(raw({ structure: { framework: 'star', why: ' ', steps: STEPS } }), null)?.structure).toBeNull()
  })
})

describe('cleaning the lists', () => {
  it('drops invalid topics and keeps at most 4', () => {
    expect(parseDirection(raw({ missing: ['a', '', 'b', 7, 'c', 'd', 'e'] }), null)?.missing).toEqual(['a', 'b', 'c', 'd'])
  })

  it('keeps at most 5 adjustments with a known action', () => {
    const adjustments = ['move', 'keep', 'cut', 'add', 'replace', 'keep', 'cut'].map(adjustment)
    expect(parseDirection(raw({ adjustments }), null)?.adjustments.map((item) => item.action)).toEqual(['keep', 'cut', 'add', 'replace', 'keep'])
  })

  it('keeps at most 4 questions', () => {
    const selfQuestions = ['q1', 'q2', 'q3', 'q4', 'q5']
    expect(parseDirection(raw({ selfQuestions }), null)?.selfQuestions).toEqual(['q1', 'q2', 'q3', 'q4'])
  })

  it('clips a question over 200 characters', () => {
    const selfQuestions = ['a'.repeat(201)]
    expect(parseDirection(raw({ selfQuestions }), null)?.selfQuestions[0]).toHaveLength(200)
  })
})

describe('checking the timing', () => {
  it('drops a target outside 15 to 600 seconds', () => {
    expect(parseDirection(raw({ timing: { targetSeconds: 601, advice: 'Cut.' } }), null)?.timing).toBeNull()
  })

  it('drops a target that is not an integer', () => {
    expect(parseDirection(raw({ timing: { targetSeconds: 60.5, advice: 'Cut.' } }), null)?.timing).toBeNull()
  })

  it('drops timing without advice', () => {
    expect(parseDirection(raw({ timing: { targetSeconds: 60, advice: '' } }), 90)?.timing).toBeNull()
  })

  it('uses the question target instead of the AI target', () => {
    expect(parseDirection(raw(), 90)?.timing).toEqual({ targetSeconds: 90, advice: 'Cut the introduction.' })
  })

  it('uses the question target when the AI target is invalid', () => {
    expect(parseDirection(raw({ timing: { targetSeconds: 'soon', advice: 'Cut.' } }), 120)?.timing).toEqual({ targetSeconds: 120, advice: 'Cut.' })
  })
})

describe('rejecting the whole direction', () => {
  it('returns null when the direction is missing or not an object', () => {
    expect([parseDirection(undefined, null), parseDirection('text', null), parseDirection([], null)]).toEqual([null, null, null])
  })

  it('returns null when nothing in it is valid', () => {
    expect(parseDirection({ structure: null, missing: [''], adjustments: [{}], selfQuestions: 3, timing: null }, null)).toBeNull()
  })
})
