import type { PracticeSetOption } from '@shared/coaches'
import type { PracticeStore } from '../practice/practice-store'
import { RECENT_ANSWERS_LIMIT, type PracticeContext } from './personal-coach-prompt'

export function listPracticeSetOptions(store: PracticeStore): PracticeSetOption[] {
  return store.listSets().map((set) => ({ id: set.id, name: set.name }))
}

/** Reads a practice set, its questions and the latest answers across them, without changing anything. */
export function readPracticeContext(store: PracticeStore, setId: number): PracticeContext | null {
  const set = store.getSet(setId)
  if (set === null) return null
  const questions = store.listQuestions(setId)
  const answers = questions
    .flatMap((question) => store.listAttempts(question.id).map((attempt) => ({ question: question.text, attempt })))
    .filter(({ attempt }) => attempt.answerText.trim() !== '')
    .sort((left, right) => right.attempt.createdAt.localeCompare(left.attempt.createdAt) || right.attempt.id - left.attempt.id)
    .slice(0, RECENT_ANSWERS_LIMIT)
    .map(({ question, attempt }) => ({ question, answer: attempt.answerText, score: attempt.score }))
  return { setName: set.name, questions: questions.map((question) => question.text), answers }
}
