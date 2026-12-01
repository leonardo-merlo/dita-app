import { beforeEach, describe, expect, it } from 'vitest'
import { PracticeStore } from '../practice/practice-store'
import { openDatabase } from '../storage/database'
import { listPracticeSetOptions, readPracticeContext } from './practice-context'

const VOICE = { wordsPerMinute: null, pauseCount: null, longestPauseMs: null, silencePercent: null, volumeVariationDb: null }

let store: PracticeStore

function answer(questionId: number, day: number, text: string): void {
  store.insertAttempt({ questionId, dictationId: null, createdAt: `2026-11-${String(day).padStart(2, '0')}T12:00:00.000Z`, answerText: text, durationMs: 1_000, voice: VOICE })
}

beforeEach(() => {
  store = new PracticeStore(openDatabase(':memory:'))
})

describe('reading a practice set as context', () => {
  it('returns null for an unknown set', () => {
    expect(readPracticeContext(store, 99)).toBeNull()
  })

  it('lists the set name and its questions', () => {
    const set = store.insertSet({ name: 'Interview', kind: 'interview', language: 'pt', context: '', evaluatorInstructions: '', coachIds: [] }, '2026-11-01T00:00:00.000Z')
    store.insertQuestion(set.id, 'Tell me about yourself', null, '2026-11-01T00:00:00.000Z')
    expect(readPracticeContext(store, set.id)).toEqual({ setName: 'Interview', questions: ['Tell me about yourself'], answers: [] })
  })

  it('keeps the latest 5 answers across questions, newest first, with their scores', () => {
    const set = store.insertSet({ name: 'Interview', kind: 'interview', language: 'pt', context: '', evaluatorInstructions: '', coachIds: [] }, '2026-11-01T00:00:00.000Z')
    const first = store.insertQuestion(set.id, 'Q1', null, '2026-11-01T00:00:00.000Z')
    const second = store.insertQuestion(set.id, 'Q2', null, '2026-11-01T00:00:00.000Z')
    for (let day = 1; day <= 6; day++) answer(day % 2 === 0 ? first.id : second.id, day, `answer ${day}`)
    const answers = readPracticeContext(store, set.id)?.answers ?? []
    expect(answers.map((item) => item.answer)).toEqual(['answer 6', 'answer 5', 'answer 4', 'answer 3', 'answer 2'])
    expect(answers[0]).toEqual({ question: 'Q1', answer: 'answer 6', score: null })
  })
})

describe('listing practice sets', () => {
  it('returns the id and name of each set', () => {
    const set = store.insertSet({ name: 'Pitch', kind: 'pitch', language: 'en', context: '', evaluatorInstructions: '', coachIds: [] }, '2026-11-01T00:00:00.000Z')
    expect(listPracticeSetOptions(store)).toEqual([{ id: set.id, name: 'Pitch' }])
  })
})
