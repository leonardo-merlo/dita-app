import { describe, expect, it } from 'vitest'
import { fakePracticeAnswer } from './fake-practice'
import { buildPracticeUserMessage } from './practice-prompt'
import { parsePracticeAnswer } from './practice-validation'
import { EMPTY_VOICE } from './voice-metrics'

const ANSWER = 'Eu trabalhei com atendimento comercial por cinco anos.'
const USER = buildPracticeUserMessage({
  question: 'Q',
  context: '',
  documents: [],
  answer: ANSWER,
  voice: EMPTY_VOICE,
  durationMs: 1000,
  previousFixes: null,
  targetSeconds: null
})

describe('the fake practice model', () => {
  it('answers with feedback that passes validation and quotes the answer', () => {
    expect(parsePracticeAnswer(fakePracticeAnswer(USER), ANSWER, false, null).fixes).toHaveLength(1)
  })

  it('answers with a valid direction that takes the question target', () => {
    const direction = parsePracticeAnswer(fakePracticeAnswer(USER), ANSWER, false, 90).direction
    expect(direction?.structure?.framework).toBe('star')
    expect(direction?.timing?.targetSeconds).toBe(90)
  })
})
