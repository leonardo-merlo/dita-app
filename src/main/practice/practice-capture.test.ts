import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { ARM_TIMEOUT_MS } from '@shared/practice'
import { PracticeCapture, TOO_SHORT_MESSAGE, type AnswerOutcome, type CapturedAnswer } from './practice-capture'

const ANSWER: CapturedAnswer = { dictationId: 3, rawText: 'eu trabalhei com rh por cinco anos', durationMs: 5000, wav: Buffer.alloc(44) }

let clock: Date
let outcome: AnswerOutcome
let onAnswer: Mock<(questionId: number, answer: CapturedAnswer) => void>
let changes: number

function createCapture(): PracticeCapture {
  return new PracticeCapture({
    now: () => clock,
    onChanged: () => void changes++,
    onAnswer: (questionId, answer) => {
      onAnswer(questionId, answer)
      return outcome
    }
  })
}

function advance(ms: number): void {
  clock = new Date(clock.getTime() + ms)
}

beforeEach(() => {
  clock = new Date('2026-11-12T12:00:00.000Z')
  outcome = 'accepted'
  onAnswer = vi.fn()
  changes = 0
})

describe('claiming a dictation', () => {
  it('returns null when nothing is armed', () => {
    expect(createCapture().claim()).toBeNull()
  })

  it('returns the set language when a question is armed', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    expect(capture.claim()).toEqual({ language: 'en' })
  })

  it('moves the armed state to the last question armed', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.arm({ questionId: 8, language: 'pt' })
    expect(capture.state().armed?.questionId).toBe(8)
  })
})

describe('delivering an answer', () => {
  it('hands the answer to the claimed question and disarms', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    capture.deliver(ANSWER)
    expect(onAnswer).toHaveBeenCalledWith(7, ANSWER)
    expect(capture.state()).toEqual({ armed: null, notice: null })
  })

  it('keeps the question armed with a notice when the answer is too short', () => {
    outcome = 'too-short'
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    capture.deliver(ANSWER)
    expect(capture.state()).toMatchObject({ armed: { questionId: 7 }, notice: TOO_SHORT_MESSAGE })
  })

  it('returns false when the capture was cancelled during recording', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    capture.cancel()
    expect(capture.deliver(ANSWER)).toBe(false)
  })

  it('notifies a change when the answer is delivered', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    changes = 0
    capture.deliver(ANSWER)
    expect(changes).toBe(1)
  })
})

describe('expiring and releasing', () => {
  it('disarms 10 minutes after arming without a dictation', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    advance(ARM_TIMEOUT_MS)
    expect(capture.claim()).toBeNull()
  })

  it('keeps a dictation that started before the limit', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    advance(ARM_TIMEOUT_MS - 1000)
    capture.claim()
    advance(3 * 60_000)
    expect(capture.deliver(ANSWER)).toBe(true)
  })

  it('disarms when the claimed dictation produced nothing', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    capture.release()
    expect(capture.state().armed).toBeNull()
  })

  it('disarms and rethrows when saving the answer fails', () => {
    onAnswer.mockImplementation(() => {
      throw new Error('disk full')
    })
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.claim()
    expect(() => capture.deliver(ANSWER)).toThrow('disk full')
    expect(capture.state().armed).toBeNull()
  })

  it('cancels only the question it is asked to cancel', () => {
    const capture = createCapture()
    capture.arm({ questionId: 7, language: 'en' })
    capture.cancelQuestion(8)
    expect(capture.state().armed?.questionId).toBe(7)
  })
})
