import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest'
import { MAX_DOCUMENT, MAX_DOCUMENTS, MAX_EVALUATOR_INSTRUCTIONS, MAX_QUESTIONS_PER_SET } from '@shared/practice'
import { encodeWav } from '@shared/wav'
import { INVALID_ANSWER_MESSAGE } from '../coach/coach-validation'
import type { AnswerCommentInput } from '../coaches/personal-coach-prompt'
import { PersonalCoachStore } from '../coaches/personal-coach-store'
import { openDatabase, type Db } from '../storage/database'
import { MissingApiKeyError } from '../transcription/transcriber'
import { PRACTICE_FAILED_MESSAGE, type PracticeModel } from './groq-practice'
import { PracticeCapture, TOO_SHORT_MESSAGE, type CapturedAnswer } from './practice-capture'
import {
  ALREADY_SCORING_MESSAGE,
  INTERRUPTED_MESSAGE,
  INVALID_TARGET_MESSAGE,
  NO_API_KEY_MESSAGE,
  PracticeService,
  setDocumentsTooLongMessage,
  TOO_MANY_DOCUMENTS_MESSAGE,
  TOO_MANY_QUESTIONS_MESSAGE
} from './practice-service'
import { PracticeStore } from './practice-store'
import { EMPTY_VOICE } from './voice-metrics'

const ANSWER_TEXT = 'Então eu trabalhei com atendimento comercial por cinco anos e hoje sou desenvolvedor.'
const SET = { name: ' Full Stack ', kind: 'interview', language: 'en', context: ' Junior role ' }

function criterion(score: number): Record<string, unknown> {
  return { score, reason: 'Motivo.' }
}

const FEEDBACK = {
  summary: 'Boa resposta.',
  criteria: { clarity: criterion(15), persuasion: criterion(12), wording: criterion(14), relevance: criterion(16), delivery: criterion(13) },
  strengths: ['Começo claro.'],
  fixes: [{ youSaid: 'eu trabalhei com atendimento comercial', tryInstead: 'I led sales', why: 'Mais forte.' }],
  rewrite: 'A better answer.',
  progress: 'Melhorou.'
}

let clock: Date
let db: Db
let store: PracticeStore

function answering(answer: unknown = FEEDBACK): { score: Mock<(system: string, user: string) => Promise<unknown>> } {
  return { score: vi.fn(async (_system: string, _user: string) => answer) }
}

function failing(error: Error): PracticeModel {
  return { score: vi.fn(async () => Promise.reject(error)) }
}

function gated(): { model: PracticeModel; open: () => void; calls: () => number } {
  let open: () => void = () => undefined
  let calls = 0
  const gate = new Promise<void>((resolve) => {
    open = resolve
  })
  return {
    model: {
      score: async () => {
        calls++
        await gate
        return FEEDBACK
      }
    },
    open: () => open(),
    calls: () => calls
  }
}

interface ServiceOptions {
  getSettings?: () => { language: string; coachModel: string }
  onChanged?: () => void
  commentOnAnswer?: (coachId: number, input: AnswerCommentInput) => Promise<string>
}

function createService(model: PracticeModel = answering(), options: ServiceOptions = {}): { service: PracticeService; capture: PracticeCapture } {
  let service: PracticeService | null = null
  const capture = new PracticeCapture({
    now: () => clock,
    onChanged: () => undefined,
    onAnswer: (questionId, answer) => {
      if (service === null) throw new Error('Service not ready')
      return service.acceptAnswer(questionId, answer)
    }
  })
  service = new PracticeService({
    store,
    capture,
    model,
    commentOnAnswer: options.commentOnAnswer ?? (async (coachId) => `Comment by ${coachId}`),
    getSettings: options.getSettings ?? (() => ({ language: 'pt', coachModel: 'coach-model' })),
    hasApiKey: () => true,
    now: () => clock,
    onChanged: options.onChanged ?? (() => undefined),
    log: () => undefined
  })
  return { service, capture }
}

function deliverAnswer(service: PracticeService, capture: PracticeCapture, questionId: number): void {
  service.arm(questionId)
  capture.claim()
  capture.deliver(answerOf())
}

function answerOf(rawText = ANSWER_TEXT): CapturedAnswer {
  return { dictationId: 1, rawText, durationMs: 6000, wav: Buffer.from(encodeWav(new Float32Array(16_000), 16_000)) }
}

async function answer(service: PracticeService, capture: PracticeCapture, questionId: number, rawText = ANSWER_TEXT): Promise<void> {
  service.arm(questionId)
  capture.claim()
  capture.deliver(answerOf(rawText))
  await service.whenIdle()
}

function questionIn(service: PracticeService): number {
  const set = service.createSet(SET)
  return service.createQuestion(set.id, ' Tell me about yourself ', null).id
}

beforeEach(() => {
  clock = new Date('2026-11-12T12:00:00.000Z')
  db = openDatabase(':memory:')
  store = new PracticeStore(db)
})

describe('managing sets and questions', () => {
  it('creates a set with trimmed fields', () => {
    expect(createService().service.createSet(SET)).toMatchObject({ name: 'Full Stack', context: 'Junior role', kind: 'interview', language: 'en' })
  })

  it('rejects an empty name, an unknown kind and an unknown language', () => {
    const { service } = createService()
    expect(() => service.createSet({ ...SET, name: ' ' })).toThrow('The name must have 1–80 characters')
    expect(() => service.createSet({ ...SET, kind: 'meeting' })).toThrow('Invalid kind')
    expect(() => service.createSet({ ...SET, language: 'fr' })).toThrow('Invalid language')
  })

  it('creates a set without evaluator instructions when they are missing', () => {
    expect(createService().service.createSet(SET).evaluatorInstructions).toBe('')
  })

  it('saves trimmed evaluator instructions', () => {
    expect(createService().service.createSet({ ...SET, evaluatorInstructions: '  Be strict.  ' }).evaluatorInstructions).toBe('Be strict.')
  })

  it('rejects evaluator instructions over the limit', () => {
    const { service } = createService()
    expect(() => service.createSet({ ...SET, evaluatorInstructions: 'a'.repeat(MAX_EVALUATOR_INSTRUCTIONS + 1) })).toThrow(
      'The evaluator instructions must have 0–4,000 characters'
    )
  })

  it('rejects a question over the limit of a set', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    for (let index = 0; index < MAX_QUESTIONS_PER_SET; index++) service.createQuestion(set.id, `Question ${index}`, null)
    expect(() => service.createQuestion(set.id, 'One more', null)).toThrow(TOO_MANY_QUESTIONS_MESSAGE)
  })

  it('lists a new set without a score', () => {
    const { service } = createService()
    questionIn(service)
    expect(service.view().sets[0]).toMatchObject({ score: null, practiced: 0, questionCount: 1 })
  })
})

describe('answering a question', () => {
  it('saves a scored attempt with the summed score', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]).toMatchObject({ status: 'done', score: 70, answerText: ANSWER_TEXT })
  })

  it('sends the raw answer and writes phrases in the set language', async () => {
    const model = answering()
    const { service, capture } = createService(model)
    await answer(service, capture, questionIn(service))
    const [system, user] = model.score.mock.calls[0] ?? ['', '']
    expect(user).toContain(ANSWER_TEXT)
    expect(system).toContain('"tryInstead" and "rewrite" in English')
  })

  it('appends the evaluator instructions of the set to the system prompt', async () => {
    const model = answering()
    const { service, capture } = createService(model)
    const set = service.createSet({ ...SET, evaluatorInstructions: 'Be strict about numbers.' })
    await answer(service, capture, service.createQuestion(set.id, 'Tell me about yourself', null).id)
    expect(model.score.mock.calls[0]?.[0]).toMatch(/Answer only with the JSON object\.[\s\S]*Be strict about numbers\.$/)
  })

  it('stores the voice metrics measured from the audio', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]?.voice).toEqual(EMPTY_VOICE)
  })

  it('keeps the question armed when the answer is too short', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    await answer(service, capture, questionId, 'oi tudo bem')
    expect(service.view()).toMatchObject({ armed: { questionId }, notice: TOO_SHORT_MESSAGE })
    expect(service.getQuestion(questionId).attempts).toEqual([])
  })

  it('disarms after the answer', async () => {
    const { service, capture } = createService()
    await answer(service, capture, questionIn(service))
    expect(service.view().armed).toBeNull()
  })
})

describe('failing to score', () => {
  it('saves the attempt as failed without an API key', async () => {
    const { service, capture } = createService(failing(new MissingApiKeyError()))
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]).toMatchObject({ status: 'failed', error: NO_API_KEY_MESSAGE, answerText: ANSWER_TEXT })
  })

  it('saves the attempt as failed when Groq fails', async () => {
    const { service, capture } = createService(failing(new Error('network down')))
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]?.error).toBe(PRACTICE_FAILED_MESSAGE)
  })

  it('marks the attempt as failed when reading the settings throws', async () => {
    const { service, capture } = createService(answering(), {
      getSettings: () => {
        throw new Error('settings unreadable')
      }
    })
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(store.listAttempts(questionId)[0]).toMatchObject({ status: 'failed', error: PRACTICE_FAILED_MESSAGE, model: null })
    await expect(service.whenIdle()).resolves.toBeUndefined()
  })

  it('keeps scoring when the change notification throws', async () => {
    let ready = false
    const { service, capture } = createService(answering(), {
      onChanged: () => {
        if (ready) throw new Error('window closed')
      }
    })
    const questionId = questionIn(service)
    ready = true
    await answer(service, capture, questionId)
    expect(store.listAttempts(questionId)[0]?.status).toBe('done')
  })

  it('saves the attempt as failed for an invalid answer', async () => {
    const { service, capture } = createService(answering({ summary: 'only this' }))
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]?.error).toBe(INVALID_ANSWER_MESSAGE)
  })
})

describe('scoring again', () => {
  it('scores a failed attempt again', async () => {
    const model = answering()
    model.score.mockRejectedValueOnce(new Error('network down'))
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    await service.rescore(service.getQuestion(questionId).attempts[0]?.id)
    expect(service.getQuestion(questionId).attempts[0]).toMatchObject({ status: 'done', score: 70, error: null })
  })

  it('rejects scoring again an attempt that is being scored', async () => {
    const { model, open } = gated()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    service.arm(questionId)
    capture.claim()
    capture.deliver(answerOf())
    const attemptId = service.getQuestion(questionId).attempts[0]?.id
    await expect(service.rescore(attemptId)).rejects.toThrow(ALREADY_SCORING_MESSAGE)
    open()
    await service.whenIdle()
  })
})

describe('scoring in order', () => {
  it('scores one answer at a time', async () => {
    const { model, open, calls } = gated()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    deliverAnswer(service, capture, questionId)
    clock = new Date('2026-11-12T13:00:00.000Z')
    deliverAnswer(service, capture, questionId)
    await vi.waitFor(() => expect(calls()).toBe(1))
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(calls()).toBe(1)
    open()
    await service.whenIdle()
  })
})

describe('using the previous attempt', () => {
  it('sends the previous fixes but not the previous score', async () => {
    const model = answering()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    clock = new Date('2026-11-12T13:00:00.000Z')
    await answer(service, capture, questionId)
    const user = model.score.mock.calls[1]?.[1] ?? ''
    expect(user).toContain('"youSaid":"eu trabalhei com atendimento comercial"')
    expect(user).not.toContain('70')
  })

  it('drops the progress line on the first attempt', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]?.feedback?.progress).toBeNull()
  })

  it('keeps the progress line from the second attempt on', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    clock = new Date('2026-11-12T13:00:00.000Z')
    await answer(service, capture, questionId)
    const newest = store.listAttempts(questionId).find((item) => item.createdAt === clock.toISOString())
    expect(newest?.feedback?.progress).toBe('Melhorou.')
  })

  it('treats a previous attempt without fixes as no previous attempt', async () => {
    const model = answering({ ...FEEDBACK, fixes: [] })
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    await answer(service, capture, questionId)
    clock = new Date('2026-11-12T13:00:00.000Z')
    await answer(service, capture, questionId)
    const newest = store.listAttempts(questionId).find((item) => item.createdAt === clock.toISOString())
    expect(model.score.mock.calls[1]?.[1]).toContain('<previous>\nnone\n</previous>')
    expect(newest?.feedback?.progress).toBeNull()
  })
})

describe('reading scores', () => {
  it('shows the set score, practiced count and weakest criterion', async () => {
    const { service, capture } = createService()
    const questionId = questionIn(service)
    service.createQuestion(service.getQuestion(questionId).set.id, 'Why us?', null)
    await answer(service, capture, questionId)
    expect(service.getSet(service.getQuestion(questionId).set.id)).toMatchObject({ score: 70, practiced: 1, weakest: 'persuasion' })
  })
})

describe('deleting and recovering', () => {
  it('discards the result when the question is deleted while scoring', async () => {
    const { model, open } = gated()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    service.arm(questionId)
    capture.claim()
    capture.deliver(answerOf())
    const attemptId = service.getQuestion(questionId).attempts[0]?.id ?? 0
    service.deleteQuestion(questionId)
    open()
    await expect(service.whenIdle()).resolves.toBeUndefined()
    expect(store.getAttempt(attemptId)).toBeNull()
  })

  it('cancels the armed question when its set is deleted', () => {
    const { service } = createService()
    const questionId = questionIn(service)
    service.arm(questionId)
    service.deleteSet(service.getQuestion(questionId).set.id)
    expect(service.view().armed).toBeNull()
  })

  it('marks attempts interrupted by a restart as failed', async () => {
    const { model, open } = gated()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    service.arm(questionId)
    capture.claim()
    capture.deliver(answerOf())
    createService().service.recoverInterrupted()
    expect(store.listAttempts(questionId)[0]).toMatchObject({ status: 'failed', error: INTERRUPTED_MESSAGE })
    open()
    await service.whenIdle()
  })
})

describe('setting a target time', () => {
  it('saves the target time of a new question', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    expect(service.createQuestion(set.id, 'Why us?', 90).targetSeconds).toBe(90)
  })

  it('clears the target time when editing', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    const question = service.createQuestion(set.id, 'Why us?', 90)
    expect(service.updateQuestion(question.id, ' Why this company? ', null)).toMatchObject({ text: 'Why this company?', targetSeconds: null })
  })

  it('rejects a target time that is not offered', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    expect(() => service.createQuestion(set.id, 'Why us?', 45)).toThrow(INVALID_TARGET_MESSAGE)
    expect(() => service.createQuestion(set.id, 'Why us?', '90')).toThrow(INVALID_TARGET_MESSAGE)
    expect(() => service.updateQuestion(1, 'Why us?', undefined)).toThrow(INVALID_TARGET_MESSAGE)
  })
})

describe('sending documents and the target time', () => {
  it('sends the documents linked to the set and not the others', async () => {
    const model = answering()
    const { service, capture } = createService(model)
    const questionId = questionIn(service)
    const other = service.createSet({ ...SET, name: 'Pitch' })
    store.insertDocument({ name: 'Résumé', content: 'Five years in sales', setIds: [service.getQuestion(questionId).set.id] }, clock.toISOString())
    store.insertDocument({ name: 'Product', content: 'Steel catalog', setIds: [other.id] }, clock.toISOString())
    await answer(service, capture, questionId)
    const user = model.score.mock.calls[0]?.[1] ?? ''
    expect(user).toContain('Document: Résumé\nFive years in sales')
    expect(user).not.toContain('Steel catalog')
  })

  it('sends the target time of the question', async () => {
    const model = answering()
    const { service, capture } = createService(model)
    const set = service.createSet(SET)
    const question = service.createQuestion(set.id, 'Why us?', 90)
    await answer(service, capture, question.id)
    expect(model.score.mock.calls[0]?.[1]).toContain('<target>\n90 seconds\n</target>')
  })
})

describe('applying the target time to the direction', () => {
  it('replaces the timing target with the question target', async () => {
    const direction = { structure: null, missing: [], adjustments: [], selfQuestions: [], timing: { targetSeconds: 60, advice: 'Cut the intro.' } }
    const { service, capture } = createService(answering({ ...FEEDBACK, direction }))
    const set = service.createSet(SET)
    const question = service.createQuestion(set.id, 'Why us?', 90)
    await answer(service, capture, question.id)
    expect(service.getQuestion(question.id).attempts[0]?.feedback?.direction?.timing).toEqual({ targetSeconds: 90, advice: 'Cut the intro.' })
  })
})

function documentFor(setIds: unknown, content = 'Five years in sales'): Record<string, unknown> {
  return { name: ' Résumé ', content, setIds }
}

describe('managing documents', () => {
  it('creates a document with a trimmed name and its sets once each', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    expect(service.createDocument(documentFor([set.id, set.id]))).toMatchObject({ name: 'Résumé', content: 'Five years in sales', setIds: [set.id] })
  })

  it('rejects an empty document name', () => {
    const { service } = createService()
    expect(() => service.createDocument({ ...documentFor([]), name: ' ' })).toThrow('The name must have 1–80 characters')
  })

  it('rejects a document text over the limit with the formatted limit', () => {
    const { service } = createService()
    expect(() => service.createDocument(documentFor([], 'a'.repeat(MAX_DOCUMENT + 1)))).toThrow(
      `The text must have 1–${MAX_DOCUMENT.toLocaleString('en-US')} characters`
    )
  })

  it('collapses line breaks in a document name into single spaces', () => {
    const { service } = createService()
    expect(service.createDocument({ ...documentFor([]), name: 'CV\nDocument:  X' }).name).toBe('CV Document: X')
  })

  it('rejects more documents than the limit', () => {
    const { service } = createService()
    for (let index = 0; index < MAX_DOCUMENTS; index++) service.createDocument(documentFor([]))
    expect(() => service.createDocument(documentFor([]))).toThrow(TOO_MANY_DOCUMENTS_MESSAGE)
  })

  it('rejects a document linked to an unknown set', () => {
    const { service } = createService()
    expect(() => service.createDocument(documentFor([99]))).toThrow('Set not found')
  })

  it('rejects document sets that are not a list', () => {
    const { service } = createService()
    expect(() => service.createDocument(documentFor(3))).toThrow('Invalid sets')
  })

  it('rejects updating an unknown document before checking the set total', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    service.createDocument(documentFor([set.id], 'a'.repeat(MAX_DOCUMENT)))
    expect(() => service.updateDocument(99, documentFor([set.id], 'b'.repeat(MAX_DOCUMENT)))).toThrow('Document not found')
  })

  it('rejects deleting an unknown document', () => {
    const { service } = createService()
    expect(() => service.deleteDocument(99)).toThrow('Document not found')
  })

  it('updates the name, the text and the links', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    const saved = service.createDocument(documentFor([]))
    expect(service.updateDocument(saved.id, { name: 'CV', content: 'New text', setIds: [set.id] })).toMatchObject({ name: 'CV', content: 'New text', setIds: [set.id] })
  })

  it('deletes a document', () => {
    const { service } = createService()
    const saved = service.createDocument(documentFor([]))
    service.deleteDocument(saved.id)
    expect(service.listDocuments()).toEqual([])
  })

  it('keeps a document when its set is deleted', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    service.createDocument(documentFor([set.id]))
    service.deleteSet(set.id)
    expect(service.listDocuments()[0]?.setIds).toEqual([])
  })
})

describe('limiting the documents of a set', () => {
  it('names the set in the message', () => {
    expect(setDocumentsTooLongMessage('Pitch')).toBe('The documents of "Pitch" would pass 15,000 characters')
  })

  it('rejects a link that would pass the total of the set and saves nothing', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    service.createDocument(documentFor([set.id], 'a'.repeat(MAX_DOCUMENT)))
    expect(() => service.createDocument(documentFor([set.id], 'b'.repeat(5_001)))).toThrow(setDocumentsTooLongMessage('Full Stack'))
    expect(service.listDocuments()).toHaveLength(1)
  })

  it('rejects growing a linked document past the total and keeps the old text', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    service.createDocument(documentFor([set.id], 'a'.repeat(MAX_DOCUMENT)))
    const second = service.createDocument(documentFor([set.id], 'b'.repeat(4_000)))
    expect(() => service.updateDocument(second.id, documentFor([set.id], 'b'.repeat(5_001)))).toThrow(setDocumentsTooLongMessage('Full Stack'))
    expect(service.listDocuments().find((item) => item.id === second.id)?.content).toHaveLength(4_000)
  })

  it('rejects linking an existing document to a full set and keeps the old links', () => {
    const { service } = createService()
    const full = service.createSet(SET)
    const other = service.createSet({ ...SET, name: 'Pitch' })
    service.createDocument(documentFor([full.id], 'a'.repeat(MAX_DOCUMENT)))
    const second = service.createDocument(documentFor([other.id], 'b'.repeat(6_000)))
    expect(() => service.updateDocument(second.id, documentFor([other.id, full.id], 'b'.repeat(6_000)))).toThrow(setDocumentsTooLongMessage('Full Stack'))
    expect(service.listDocuments().find((item) => item.id === second.id)?.setIds).toEqual([other.id])
  })

  it('accepts documents that fill the total exactly', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    service.createDocument(documentFor([set.id], 'a'.repeat(MAX_DOCUMENT)))
    service.createDocument(documentFor([set.id], 'b'.repeat(5_000)))
    expect(service.listDocuments()).toHaveLength(2)
  })
})

describe('showing documents on the set page', () => {
  it('lists the linked documents by name', () => {
    const { service } = createService()
    const set = service.createSet(SET)
    const saved = service.createDocument(documentFor([set.id]))
    expect(service.getSet(set.id).documents).toEqual([{ id: saved.id, name: 'Résumé' }])
  })
})

describe('commenting with the coaches of a set', () => {
  function coach(name: string): number {
    return new PersonalCoachStore(db).insert({ name, method: 'Method', focus: 'Voice' }, '2026-11-01T00:00:00.000Z').id
  }

  function questionWithCoaches(service: PracticeService, coachIds: number[]): number {
    const set = service.createSet({ ...SET, coachIds })
    return service.createQuestion(set.id, 'Tell me about yourself', null).id
  }

  it('saves a comment from each linked coach', async () => {
    const vinh = coach('Vinh Giang')
    const { service, capture } = createService()
    const questionId = questionWithCoaches(service, [vinh])
    await answer(service, capture, questionId)
    expect(service.getQuestion(questionId).attempts[0]?.comments).toMatchObject([{ coachId: vinh, coachName: 'Vinh Giang', text: `Comment by ${vinh}` }])
  })

  it('asks only the coaches linked to the set', async () => {
    const linked = coach('Linked')
    coach('Other')
    const commentOnAnswer = vi.fn(async (_coachId: number, _input: AnswerCommentInput) => 'Nice.')
    const { service, capture } = createService(answering(), { commentOnAnswer })
    await answer(service, capture, questionWithCoaches(service, [linked]))
    expect(commentOnAnswer.mock.calls.map(([coachId]) => coachId)).toEqual([linked])
  })

  it('sends the question, the answer, the score and the summary', async () => {
    const commentOnAnswer = vi.fn(async (_coachId: number, _input: AnswerCommentInput) => 'Nice.')
    const { service, capture } = createService(answering(), { commentOnAnswer })
    await answer(service, capture, questionWithCoaches(service, [coach('Vinh Giang')]))
    expect(commentOnAnswer.mock.calls[0]?.[1]).toEqual({
      question: 'Tell me about yourself',
      answer: ANSWER_TEXT,
      score: 70,
      summary: FEEDBACK.summary,
      language: 'pt'
    })
  })

  it('asks no coach for a set without coaches', async () => {
    const commentOnAnswer = vi.fn(async (_coachId: number, _input: AnswerCommentInput) => 'Nice.')
    const { service, capture } = createService(answering(), { commentOnAnswer })
    await answer(service, capture, questionIn(service))
    expect(commentOnAnswer).not.toHaveBeenCalled()
  })

  it('asks no coach when the scoring fails', async () => {
    const commentOnAnswer = vi.fn(async (_coachId: number, _input: AnswerCommentInput) => 'Nice.')
    const { service, capture } = createService(failing(new Error('network down')), { commentOnAnswer })
    await answer(service, capture, questionWithCoaches(service, [coach('Vinh Giang')]))
    expect(commentOnAnswer).not.toHaveBeenCalled()
  })

  it('keeps the score and the other comments when one coach fails', async () => {
    const broken = coach('Broken')
    const working = coach('Working')
    const { service, capture } = createService(answering(), {
      commentOnAnswer: async (coachId) => (coachId === broken ? Promise.reject(new Error('network down')) : 'Good pace.')
    })
    const questionId = questionWithCoaches(service, [broken, working])
    await answer(service, capture, questionId)
    const attempt = service.getQuestion(questionId).attempts[0]
    expect(attempt).toMatchObject({ status: 'done', score: 70 })
    expect(attempt?.comments.map((comment) => comment.coachName)).toEqual(['Working'])
  })

  it('shows the comments as pending until the coaches answer', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { service, capture } = createService(answering(), {
      commentOnAnswer: async () => {
        await gate
        return 'Nice.'
      }
    })
    const questionId = questionWithCoaches(service, [coach('Vinh Giang')])
    deliverAnswer(service, capture, questionId)
    await vi.waitFor(() => expect(service.getQuestion(questionId).attempts[0]?.commenting).toBe(true))
    release()
    await service.whenIdle()
    expect(service.getQuestion(questionId).attempts[0]).toMatchObject({ commenting: false, comments: [{ text: 'Nice.' }] })
  })

  it('notifies a change when the comments arrive', async () => {
    const onChanged = vi.fn()
    const { service, capture } = createService(answering(), { onChanged })
    const questionId = questionWithCoaches(service, [coach('Vinh Giang')])
    onChanged.mockClear()
    await answer(service, capture, questionId)
    expect(onChanged).toHaveBeenCalledTimes(2)
  })

  it('regenerates the comments when an answer is scored again', async () => {
    let take = 'First take.'
    const { service, capture } = createService(answering(), { commentOnAnswer: async () => take })
    const questionId = questionWithCoaches(service, [coach('Vinh Giang')])
    await answer(service, capture, questionId)
    const attemptId = service.getQuestion(questionId).attempts[0]?.id ?? 0
    store.markFailed(attemptId, 'Scoring was interrupted. Try again.', null)
    take = 'Second take.'
    await service.rescore(attemptId)
    await service.whenIdle()
    expect(service.getAttempt(attemptId).comments.map((comment) => comment.text)).toEqual(['Second take.'])
  })

  it('lists the linked coaches on the set page', () => {
    const vinh = coach('Vinh Giang')
    const { service } = createService()
    const set = service.createSet({ ...SET, coachIds: [vinh] })
    expect(service.getSet(set.id).coaches).toEqual([{ id: vinh, name: 'Vinh Giang' }])
  })

  it('rejects an invalid coach id', () => {
    const { service } = createService()
    expect(() => service.createSet({ ...SET, coachIds: ['x'] })).toThrow('Invalid coach id')
  })
})
