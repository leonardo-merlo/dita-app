import { beforeEach, describe, expect, it } from 'vitest'
import type { PracticeFeedback, PracticeSetInput } from '@shared/types'
import { PersonalCoachStore } from '../coaches/personal-coach-store'
import { openDatabase, type Db } from '../storage/database'
import { PracticeStore, type NewAttempt } from './practice-store'
import { EMPTY_VOICE } from './voice-metrics'

const NOW = '2026-11-12T12:00:00.000Z'
const LATER = '2026-11-12T13:00:00.000Z'
const SET: PracticeSetInput = { name: 'Full Stack', kind: 'interview', language: 'en', context: 'Junior role', evaluatorInstructions: '', coachIds: [] }
const FEEDBACK: PracticeFeedback = {
  summary: 'Good start.',
  criteria: {
    clarity: { score: 15, reason: 'r' },
    persuasion: { score: 12, reason: 'r' },
    wording: { score: 14, reason: 'r' },
    relevance: { score: 16, reason: 'r' },
    delivery: { score: 13, reason: 'r' }
  },
  strengths: ['Clear'],
  fixes: [],
  rewrite: 'Better answer.',
  progress: null,
  direction: { structure: null, missing: ['A project with numbers'], adjustments: [], selfQuestions: [], timing: null }
}

let db: Db
let store: PracticeStore

function attemptFor(questionId: number, createdAt = NOW): NewAttempt {
  return { questionId, dictationId: 4, createdAt, answerText: 'I worked in sales for five years', durationMs: 6000, voice: EMPTY_VOICE }
}

beforeEach(() => {
  db = openDatabase(':memory:')
  store = new PracticeStore(db)
})

describe('storing sets', () => {
  it('reads back a saved set', () => {
    const saved = store.insertSet(SET, NOW)
    expect(store.getSet(saved.id)).toEqual(saved)
  })

  it('updates a set and its update time', () => {
    const saved = store.insertSet(SET, NOW)
    expect(store.updateSet(saved.id, { ...SET, name: 'Pitch' }, LATER)).toMatchObject({ name: 'Pitch', updatedAt: LATER, createdAt: NOW })
  })

  it('reads back the evaluator instructions of a set', () => {
    const saved = store.insertSet({ ...SET, evaluatorInstructions: 'Be strict about numbers.' }, NOW)
    expect(store.getSet(saved.id)?.evaluatorInstructions).toBe('Be strict about numbers.')
  })

  it('stores empty evaluator instructions as null', () => {
    const saved = store.insertSet(SET, NOW)
    const row = db.prepare('SELECT evaluator_instructions FROM practice_sets WHERE id = ?').get(saved.id) as unknown as { evaluator_instructions: string | null }
    expect(row.evaluator_instructions).toBeNull()
  })

  it('updates the evaluator instructions of a set', () => {
    const saved = store.insertSet(SET, NOW)
    expect(store.updateSet(saved.id, { ...SET, evaluatorInstructions: 'Focus on results.' }, LATER)?.evaluatorInstructions).toBe('Focus on results.')
  })

  it('returns null when updating an unknown set', () => {
    expect(store.updateSet(99, SET, NOW)).toBeNull()
  })
})

describe('storing questions', () => {
  it('keeps questions in the order they were added', () => {
    const set = store.insertSet(SET, NOW)
    store.insertQuestion(set.id, 'Tell me about yourself', null, NOW)
    store.insertQuestion(set.id, 'Why this company?', null, NOW)
    expect(store.listQuestions(set.id).map((question) => [question.text, question.position])).toEqual([
      ['Tell me about yourself', 0],
      ['Why this company?', 1]
    ])
  })

  it('counts the questions of a set', () => {
    const set = store.insertSet(SET, NOW)
    store.insertQuestion(set.id, 'One', null, NOW)
    expect(store.countQuestions(set.id)).toBe(1)
  })
})

describe('storing attempts', () => {
  it('starts an attempt as scoring', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    expect(store.insertAttempt(attemptFor(question.id))).toMatchObject({ status: 'scoring', score: null, feedback: null })
  })

  it('reads back a scored attempt', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    store.markDone(attempt.id, 70, FEEDBACK, 'coach-model')
    expect(store.getAttempt(attempt.id)).toMatchObject({ status: 'done', score: 70, feedback: FEEDBACK, model: 'coach-model', error: null })
  })

  it('lists attempts newest first', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const first = store.insertAttempt(attemptFor(question.id, NOW))
    const second = store.insertAttempt(attemptFor(question.id, LATER))
    expect(store.listAttempts(question.id).map((attempt) => attempt.id)).toEqual([second.id, first.id])
  })

  it('marks attempts left scoring as failed', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    store.failInterrupted('Interrupted')
    expect(store.getAttempt(attempt.id)).toMatchObject({ status: 'failed', error: 'Interrupted' })
  })
})

describe('deleting', () => {
  it('deletes a set with its questions and attempts', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    store.deleteSet(set.id)
    expect([store.getSet(set.id), store.getQuestion(question.id), store.getAttempt(attempt.id)]).toEqual([null, null, null])
  })

  it('deletes a question with its attempts and keeps the set', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    store.deleteQuestion(question.id)
    expect([store.getSet(set.id)?.id, store.getAttempt(attempt.id)]).toEqual([set.id, null])
  })

  it('deletes one attempt', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    store.deleteAttempt(attempt.id)
    expect(store.listAttempts(question.id)).toEqual([])
  })
})

describe('storing a target time', () => {
  it('reads back the target time of a question', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', 90, NOW)
    expect(store.getQuestion(question.id)?.targetSeconds).toBe(90)
  })

  it('updates the text and the target time', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', 90, NOW)
    expect(store.updateQuestion(question.id, 'Two', null, LATER)).toMatchObject({ text: 'Two', targetSeconds: null, updatedAt: LATER })
  })
})

describe('storing documents', () => {
  it('reads back a document with its sets in order', () => {
    const first = store.insertSet(SET, NOW)
    const second = store.insertSet(SET, NOW)
    const saved = store.insertDocument({ name: 'Résumé', content: 'Five years in sales', setIds: [second.id, first.id] }, NOW)
    expect(saved.setIds).toEqual([first.id, second.id])
    expect(store.getDocument(saved.id)).toEqual(saved)
  })

  it('updates a document and replaces its links', () => {
    const first = store.insertSet(SET, NOW)
    const second = store.insertSet(SET, NOW)
    const saved = store.insertDocument({ name: 'Résumé', content: 'Old', setIds: [first.id] }, NOW)
    expect(store.updateDocument(saved.id, { name: 'CV', content: 'New', setIds: [second.id] }, LATER)).toMatchObject({
      name: 'CV',
      content: 'New',
      setIds: [second.id],
      createdAt: NOW,
      updatedAt: LATER
    })
  })

  it('returns null when updating an unknown document', () => {
    expect(store.updateDocument(99, { name: 'CV', content: 'New', setIds: [] }, NOW)).toBeNull()
  })

  it('counts and lists the documents in the order they were added', () => {
    store.insertDocument({ name: 'A', content: 'a', setIds: [] }, NOW)
    store.insertDocument({ name: 'B', content: 'b', setIds: [] }, NOW)
    expect([store.countDocuments(), store.listDocuments().map((item) => item.name)]).toEqual([2, ['A', 'B']])
  })
})

describe('reading the documents of a set', () => {
  it('lists only the documents linked to the set', () => {
    const set = store.insertSet(SET, NOW)
    const other = store.insertSet(SET, NOW)
    store.insertDocument({ name: 'Résumé', content: 'a', setIds: [set.id] }, NOW)
    store.insertDocument({ name: 'Product', content: 'b', setIds: [other.id] }, NOW)
    expect(store.listSetDocuments(set.id).map((item) => item.name)).toEqual(['Résumé'])
  })
})

describe('deleting documents and links', () => {
  it('deletes a document with its links', () => {
    const set = store.insertSet(SET, NOW)
    const saved = store.insertDocument({ name: 'Résumé', content: 'a', setIds: [set.id] }, NOW)
    store.deleteDocument(saved.id)
    expect([store.getDocument(saved.id), store.listSetDocuments(set.id)]).toEqual([null, []])
  })

  it('removes the links of a deleted set and keeps its documents', () => {
    const set = store.insertSet(SET, NOW)
    const saved = store.insertDocument({ name: 'Résumé', content: 'a', setIds: [set.id] }, NOW)
    store.deleteSet(set.id)
    expect(store.getDocument(saved.id)?.setIds).toEqual([])
  })
})

describe('reading feedback saved before the direction', () => {
  it('reads it with no direction', () => {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    const attempt = store.insertAttempt(attemptFor(question.id))
    const old = {
      summary: FEEDBACK.summary,
      criteria: FEEDBACK.criteria,
      strengths: FEEDBACK.strengths,
      fixes: FEEDBACK.fixes,
      rewrite: FEEDBACK.rewrite,
      progress: FEEDBACK.progress
    }
    db.prepare("UPDATE practice_attempts SET status = 'done', score = 70, feedback_json = ? WHERE id = ?").run(JSON.stringify(old), attempt.id)
    expect(store.getAttempt(attempt.id)?.feedback).toEqual({ ...old, direction: null })
  })
})

describe('linking coaches to a set', () => {
  function coach(name = 'Vinh Giang'): number {
    return new PersonalCoachStore(db).insert({ name, method: 'Method', focus: 'Voice' }, NOW).id
  }

  it('reads back the coaches linked to a new set', () => {
    const coachId = coach()
    const set = store.insertSet({ ...SET, coachIds: [coachId] }, NOW)
    expect(store.listSetCoaches(set.id)).toEqual([{ id: coachId, name: 'Vinh Giang' }])
  })

  it('replaces the linked coaches when a set is updated', () => {
    const first = coach('First')
    const second = coach('Second')
    const set = store.insertSet({ ...SET, coachIds: [first] }, NOW)
    expect(store.updateSet(set.id, { ...SET, coachIds: [second] }, LATER)?.coachIds).toEqual([second])
  })

  it('unlinks every coach when a set is saved without coaches', () => {
    const set = store.insertSet({ ...SET, coachIds: [coach()] }, NOW)
    store.updateSet(set.id, SET, LATER)
    expect(store.listSetCoaches(set.id)).toEqual([])
  })

  it('ignores a coach that does not exist', () => {
    expect(store.insertSet({ ...SET, coachIds: [999] }, NOW).coachIds).toEqual([])
  })

  it('removes the links of a deleted set', () => {
    const set = store.insertSet({ ...SET, coachIds: [coach()] }, NOW)
    store.deleteSet(set.id)
    expect(db.prepare('SELECT COUNT(*) AS count FROM practice_set_coaches').get()).toEqual({ count: 0 })
  })

  it('removes the links of a deleted coach', () => {
    const coachId = coach()
    const set = store.insertSet({ ...SET, coachIds: [coachId] }, NOW)
    new PersonalCoachStore(db).delete(coachId)
    expect(store.getSet(set.id)?.coachIds).toEqual([])
  })
})

describe('storing coach comments', () => {
  const COMMENT = { coachId: 1, coachName: 'Vinh Giang', text: 'Nice pause.', createdAt: NOW }

  function attemptId(): number {
    const set = store.insertSet(SET, NOW)
    const question = store.insertQuestion(set.id, 'One', null, NOW)
    return store.insertAttempt(attemptFor(question.id)).id
  }

  it('reads the comments with their attempt', () => {
    const id = attemptId()
    store.replaceComments(id, [COMMENT])
    expect(store.getAttempt(id)?.comments).toMatchObject([{ attemptId: id, coachName: 'Vinh Giang', text: 'Nice pause.' }])
  })

  it('replaces the previous comments of an attempt', () => {
    const id = attemptId()
    store.replaceComments(id, [COMMENT])
    store.replaceComments(id, [{ ...COMMENT, text: 'Second take.' }])
    expect(store.listComments(id).map((comment) => comment.text)).toEqual(['Second take.'])
  })

  it('keeps no comments for a deleted attempt', () => {
    const id = attemptId()
    store.deleteAttempt(id)
    store.replaceComments(id, [COMMENT])
    expect(store.listComments(id)).toEqual([])
  })

  it('deletes the comments with their attempt', () => {
    const id = attemptId()
    store.replaceComments(id, [COMMENT])
    store.deleteAttempt(id)
    expect(store.listComments(id)).toEqual([])
  })

  it('deletes the comments with their set', () => {
    const id = attemptId()
    store.replaceComments(id, [COMMENT])
    store.deleteSet(store.listSets()[0]?.id ?? 0)
    expect(store.listComments(id)).toEqual([])
  })

  it('deletes the comments with their question', () => {
    const id = attemptId()
    store.replaceComments(id, [COMMENT])
    store.deleteQuestion(store.getAttempt(id)?.questionId ?? 0)
    expect(store.listComments(id)).toEqual([])
  })

  it('keeps the comments of a deleted coach with its name', () => {
    const coachId = new PersonalCoachStore(db).insert({ name: 'Vinh Giang', method: 'Method', focus: 'Voice' }, NOW).id
    const id = attemptId()
    store.replaceComments(id, [{ ...COMMENT, coachId }])
    new PersonalCoachStore(db).delete(coachId)
    expect(store.listComments(id).map((comment) => comment.coachName)).toEqual(['Vinh Giang'])
  })
})
