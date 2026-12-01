import {
  isPracticeKind,
  isPracticeLanguage,
  isTargetSeconds,
  MAX_CONTEXT,
  MAX_DOCUMENT,
  MAX_DOCUMENT_NAME,
  MAX_DOCUMENTS,
  MAX_EVALUATOR_INSTRUCTIONS,
  MAX_QUESTION,
  MAX_QUESTIONS_PER_SET,
  MAX_SET_DOCUMENTS,
  MAX_SET_NAME,
  MIN_ANSWER_WORDS
} from '@shared/practice'
import type {
  PracticeAttempt,
  PracticeCoachRef,
  PracticeDocument,
  PracticeDocumentInput,
  PracticeQuestion,
  PracticeQuestionView,
  PracticeSet,
  PracticeSetInput,
  PracticeSetSummary,
  PracticeSetView,
  PracticeView
} from '@shared/types'
import type { AnswerCommentInput } from '../coaches/personal-coach-prompt'
import { tokenizeWords } from '../insights/tokenize'
import { MissingApiKeyError } from '../transcription/transcriber'
import { PRACTICE_FAILED_MESSAGE, type PracticeModel } from './groq-practice'
import type { AnswerOutcome, CapturedAnswer, PracticeCapture } from './practice-capture'
import { buildPracticeSystemPrompt, buildPracticeUserMessage, stripDataTags } from './practice-prompt'
import { criterionAverages, questionScore, recentScored, scoreEvolution, setScore, totalScore, weakestCriterion } from './practice-scores'
import type { NewComment, PracticeStore } from './practice-store'
import { InvalidPracticeAnswerError, parsePracticeAnswer } from './practice-validation'
import { measureVoice } from './voice-metrics'

export const NO_API_KEY_MESSAGE = 'Add your Groq API key in Settings'
export const INTERRUPTED_MESSAGE = 'Scoring was interrupted. Try again.'
export const ALREADY_SCORING_MESSAGE = 'This answer is already being scored'
export const ONLY_FAILED_MESSAGE = 'Only a failed answer can be scored again'
export const TOO_MANY_QUESTIONS_MESSAGE = `A set holds up to ${MAX_QUESTIONS_PER_SET} questions`
export const INVALID_TARGET_MESSAGE = 'Invalid target time'
export const TOO_MANY_DOCUMENTS_MESSAGE = `You can keep up to ${MAX_DOCUMENTS} documents`
const DOCUMENT_NOT_FOUND_MESSAGE = 'Document not found'

export function setDocumentsTooLongMessage(setName: string): string {
  return `The documents of "${setName}" would pass ${MAX_SET_DOCUMENTS.toLocaleString('en-US')} characters`
}

export interface PracticeServiceDeps {
  store: PracticeStore
  capture: PracticeCapture
  model: PracticeModel
  commentOnAnswer: (coachId: number, input: AnswerCommentInput) => Promise<string>
  getSettings: () => { language: string; coachModel: string }
  hasApiKey: () => boolean
  now: () => Date
  onChanged: () => void
  log: (error: unknown) => void
}

function toId(value: unknown, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) throw new Error(`Invalid ${label} id`)
  return value
}

function textInput(value: unknown, label: string, min: number, max: number, maxLabel: string = String(max)): string {
  if (typeof value !== 'string') throw new Error(`Invalid ${label}`)
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) throw new Error(`The ${label} must have ${min}–${maxLabel} characters`)
  return trimmed
}

function documentTextInput(value: unknown, label: string, max: number): string {
  return textInput(value, label, 1, max, max.toLocaleString('en-US'))
}

function toSetInput(value: unknown): PracticeSetInput {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid set')
  const input = value as Record<string, unknown>
  const name = textInput(input['name'], 'name', 1, MAX_SET_NAME)
  const kind = input['kind']
  const language = input['language']
  if (!isPracticeKind(kind)) throw new Error('Invalid kind')
  if (!isPracticeLanguage(language)) throw new Error('Invalid language')
  return {
    name,
    kind,
    language,
    context: textInput(input['context'] ?? '', 'context', 0, MAX_CONTEXT),
    evaluatorInstructions: textInput(
      input['evaluatorInstructions'] ?? '',
      'evaluator instructions',
      0,
      MAX_EVALUATOR_INSTRUCTIONS,
      MAX_EVALUATOR_INSTRUCTIONS.toLocaleString('en-US')
    ),
    coachIds: toCoachIds(input['coachIds'] ?? [])
  }
}

function toCoachIds(value: unknown): number[] {
  if (!Array.isArray(value)) throw new Error('Invalid coaches')
  return [...new Set(value.map((coachId: unknown) => toId(coachId, 'coach')))]
}

function toTargetSeconds(value: unknown): number | null {
  if (value === null) return null
  if (!isTargetSeconds(value)) throw new Error(INVALID_TARGET_MESSAGE)
  return value
}

function toDocumentInput(value: unknown): PracticeDocumentInput {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid document')
  const input = value as Record<string, unknown>
  const setIds: unknown = input['setIds']
  if (!Array.isArray(setIds)) throw new Error('Invalid sets')
  const name: unknown = input['name']
  return {
    name: documentTextInput(typeof name === 'string' ? name.replace(/\s+/g, ' ') : name, 'name', MAX_DOCUMENT_NAME),
    content: documentTextInput(input['content'], 'text', MAX_DOCUMENT),
    setIds: [...new Set(setIds.map((setId: unknown) => toId(setId, 'set')))]
  }
}

function failureMessage(error: unknown): string {
  if (error instanceof MissingApiKeyError) return NO_API_KEY_MESSAGE
  if (error instanceof InvalidPracticeAnswerError) return error.message
  return PRACTICE_FAILED_MESSAGE
}

export class PracticeService {
  private queue: Promise<void> = Promise.resolve()
  private readonly pending = new Set<number>()
  private readonly commenting = new Set<number>()
  private readonly commentRuns = new Set<Promise<void>>()

  constructor(private readonly deps: PracticeServiceDeps) {}

  view(): PracticeView {
    const { armed, notice } = this.deps.capture.state()
    return { sets: this.deps.store.listSets().map((set) => this.summaryOf(set)), armed, notice, hasApiKey: this.deps.hasApiKey() }
  }

  getSet(id: unknown): PracticeSetView {
    const set = this.requireSet(toId(id, 'set'))
    const questions = this.deps.store.listQuestions(set.id).map((question) => {
      const attempts = this.deps.store.listAttempts(question.id)
      return { question, score: questionScore(attempts), attemptCount: attempts.length, recent: recentScored(attempts), attempts }
    })
    const criteria = criterionAverages(questions.flatMap((item) => item.recent))
    return {
      set,
      score: setScore(questions.map((item) => item.score)),
      practiced: questions.filter((item) => item.score !== null).length,
      questions: questions.map(({ question, score, attemptCount }) => ({ question, score, attemptCount })),
      criteria,
      weakest: weakestCriterion(criteria),
      documents: this.deps.store.listSetDocuments(set.id).map((linked) => ({ id: linked.id, name: linked.name })),
      coaches: this.deps.store.listSetCoaches(set.id),
      evolution: scoreEvolution(questions.flatMap((item) => item.attempts))
    }
  }

  getQuestion(id: unknown): PracticeQuestionView {
    const question = this.requireQuestion(toId(id, 'question'))
    const attempts = this.deps.store.listAttempts(question.id).map((attempt) => this.withCommenting(attempt))
    return { set: this.requireSet(question.setId), question, score: questionScore(attempts), attempts }
  }

  getAttempt(id: unknown): PracticeAttempt {
    const attempt = this.deps.store.getAttempt(toId(id, 'answer'))
    if (attempt === null) throw new Error('Answer not found')
    return this.withCommenting(attempt)
  }

  createSet(input: unknown): PracticeSet {
    const set = this.deps.store.insertSet(toSetInput(input), this.nowIso())
    this.deps.onChanged()
    return set
  }

  updateSet(id: unknown, input: unknown): PracticeSet {
    const updated = this.deps.store.updateSet(toId(id, 'set'), toSetInput(input), this.nowIso())
    if (updated === null) throw new Error('Set not found')
    this.deps.onChanged()
    return updated
  }

  deleteSet(id: unknown): void {
    const setId = toId(id, 'set')
    for (const question of this.deps.store.listQuestions(setId)) this.deps.capture.cancelQuestion(question.id)
    this.deps.store.deleteSet(setId)
    this.deps.onChanged()
  }

  createQuestion(setId: unknown, text: unknown, targetSeconds: unknown): PracticeQuestion {
    const set = this.requireSet(toId(setId, 'set'))
    const questionText = textInput(text, 'question', 1, MAX_QUESTION)
    const target = toTargetSeconds(targetSeconds)
    if (this.deps.store.countQuestions(set.id) >= MAX_QUESTIONS_PER_SET) throw new Error(TOO_MANY_QUESTIONS_MESSAGE)
    const question = this.deps.store.insertQuestion(set.id, questionText, target, this.nowIso())
    this.deps.onChanged()
    return question
  }

  updateQuestion(id: unknown, text: unknown, targetSeconds: unknown): PracticeQuestion {
    const questionId = toId(id, 'question')
    const questionText = textInput(text, 'question', 1, MAX_QUESTION)
    const updated = this.deps.store.updateQuestion(questionId, questionText, toTargetSeconds(targetSeconds), this.nowIso())
    if (updated === null) throw new Error('Question not found')
    this.deps.onChanged()
    return updated
  }

  deleteQuestion(id: unknown): void {
    const questionId = toId(id, 'question')
    this.deps.capture.cancelQuestion(questionId)
    this.deps.store.deleteQuestion(questionId)
    this.deps.onChanged()
  }

  listDocuments(): PracticeDocument[] {
    return this.deps.store.listDocuments()
  }

  createDocument(input: unknown): PracticeDocument {
    const parsed = toDocumentInput(input)
    if (this.deps.store.countDocuments() >= MAX_DOCUMENTS) throw new Error(TOO_MANY_DOCUMENTS_MESSAGE)
    this.checkSetTotals(parsed, null)
    const saved = this.deps.store.insertDocument(parsed, this.nowIso())
    this.deps.onChanged()
    return saved
  }

  updateDocument(id: unknown, input: unknown): PracticeDocument {
    const documentId = this.requireDocument(toId(id, 'document')).id
    const parsed = toDocumentInput(input)
    this.checkSetTotals(parsed, documentId)
    const updated = this.deps.store.updateDocument(documentId, parsed, this.nowIso())
    if (updated === null) throw new Error(DOCUMENT_NOT_FOUND_MESSAGE)
    this.deps.onChanged()
    return updated
  }

  deleteDocument(id: unknown): void {
    this.deps.store.deleteDocument(this.requireDocument(toId(id, 'document')).id)
    this.deps.onChanged()
  }

  arm(questionId: unknown): void {
    const question = this.requireQuestion(toId(questionId, 'question'))
    this.deps.capture.arm({ questionId: question.id, language: this.requireSet(question.setId).language })
  }

  cancel(): void {
    this.deps.capture.cancel()
  }

  acceptAnswer(questionId: number, answer: CapturedAnswer): AnswerOutcome {
    const words = tokenizeWords(answer.rawText).length
    if (words < MIN_ANSWER_WORDS) return 'too-short'
    if (this.deps.store.getQuestion(questionId) === null) return 'accepted'
    const attempt = this.deps.store.insertAttempt({
      questionId,
      dictationId: answer.dictationId,
      createdAt: this.nowIso(),
      answerText: answer.rawText.trim(),
      durationMs: answer.durationMs,
      voice: measureVoice(answer.wav, words)
    })
    this.enqueue(attempt.id).catch((error: unknown) => this.deps.log(error))
    return 'accepted'
  }

  async rescore(attemptId: unknown): Promise<void> {
    const attempt = this.getAttempt(attemptId)
    if (this.pending.has(attempt.id) || attempt.status === 'scoring') throw new Error(ALREADY_SCORING_MESSAGE)
    if (attempt.status !== 'failed') throw new Error(ONLY_FAILED_MESSAGE)
    this.deps.store.markScoring(attempt.id)
    this.deps.store.deleteComments(attempt.id)
    this.deps.onChanged()
    await this.enqueue(attempt.id)
  }

  deleteAttempt(id: unknown): void {
    this.deps.store.deleteAttempt(toId(id, 'answer'))
    this.deps.onChanged()
  }

  recoverInterrupted(): void {
    this.deps.store.failInterrupted(INTERRUPTED_MESSAGE)
  }

  async whenIdle(): Promise<void> {
    await this.queue
    await Promise.all([...this.commentRuns])
  }

  private enqueue(attemptId: number): Promise<void> {
    this.pending.add(attemptId)
    const run = this.queue
      .then(() => this.score(attemptId))
      .finally(() => {
        this.pending.delete(attemptId)
        try {
          this.deps.onChanged()
        } catch (error) {
          this.deps.log(error)
        }
      })
    this.queue = run.catch(() => undefined)
    return run
  }

  private async score(attemptId: number): Promise<void> {
    let model: string | null = null
    try {
      const attempt = this.deps.store.getAttempt(attemptId)
      const question = attempt === null ? null : this.deps.store.getQuestion(attempt.questionId)
      const set = question === null ? null : this.deps.store.getSet(question.setId)
      if (attempt === null || question === null || set === null) return
      const settings = this.deps.getSettings()
      model = settings.coachModel
      const previousFixes =
        this.deps.store.listAttempts(question.id).find((item) => item.id !== attempt.id && item.createdAt <= attempt.createdAt && item.feedback !== null)
          ?.feedback?.fixes ?? []
      const hasPrevious = previousFixes.length > 0
      const answer = stripDataTags(attempt.answerText)
      const raw = await this.deps.model.score(
        buildPracticeSystemPrompt({
          kind: set.kind,
          setLanguage: set.language,
          appLanguage: settings.language,
          extraInstructions: set.evaluatorInstructions
        }),
        buildPracticeUserMessage({
          question: question.text,
          context: set.context,
          documents: this.deps.store.listSetDocuments(set.id).map((document) => ({ name: document.name, content: document.content })),
          answer,
          voice: attempt.voice,
          durationMs: attempt.durationMs,
          previousFixes: hasPrevious ? previousFixes : null,
          targetSeconds: question.targetSeconds
        })
      )
      const feedback = parsePracticeAnswer(raw, answer, hasPrevious, question.targetSeconds)
      const score = totalScore(feedback.criteria)
      this.deps.store.markDone(attempt.id, score, feedback, model)
      this.startComments(attempt.id, set.id, { question: question.text, answer: attempt.answerText, score, summary: feedback.summary, language: settings.language })
    } catch (error) {
      this.deps.log(error)
      this.markFailedSafely(attemptId, failureMessage(error), model)
    }
  }

  /** Each coach linked to the set comments on a scored answer, in parallel and outside the scoring queue. */
  private startComments(attemptId: number, setId: number, input: AnswerCommentInput): void {
    try {
      const coaches = this.deps.store.listSetCoaches(setId)
      if (coaches.length === 0) return
      this.commenting.add(attemptId)
      const run = this.comment(attemptId, coaches, input).finally(() => {
        this.commenting.delete(attemptId)
        this.commentRuns.delete(run)
        try {
          this.deps.onChanged()
        } catch (error) {
          this.deps.log(error)
        }
      })
      this.commentRuns.add(run)
    } catch (error) {
      this.commenting.delete(attemptId)
      this.deps.log(error)
    }
  }

  private async comment(attemptId: number, coaches: PracticeCoachRef[], input: AnswerCommentInput): Promise<void> {
    const results = await Promise.all(coaches.map((coach) => this.commentBy(coach, input)))
    try {
      this.deps.store.replaceComments(
        attemptId,
        results.filter((comment): comment is NewComment => comment !== null)
      )
    } catch (error) {
      this.deps.log(error)
    }
  }

  private async commentBy(coach: PracticeCoachRef, input: AnswerCommentInput): Promise<NewComment | null> {
    try {
      const text = (await this.deps.commentOnAnswer(coach.id, input)).trim()
      return text === '' ? null : { coachId: coach.id, coachName: coach.name, text, createdAt: this.nowIso() }
    } catch (error) {
      this.deps.log(error)
      return null
    }
  }

  private withCommenting(attempt: PracticeAttempt): PracticeAttempt {
    return this.commenting.has(attempt.id) ? { ...attempt, commenting: true } : attempt
  }

  private markFailedSafely(attemptId: number, message: string, model: string | null): void {
    try {
      if (this.deps.store.getAttempt(attemptId) !== null) this.deps.store.markFailed(attemptId, message, model)
    } catch (error) {
      this.deps.log(error)
    }
  }

  private checkSetTotals(input: PracticeDocumentInput, documentId: number | null): void {
    for (const setId of input.setIds) {
      const set = this.requireSet(setId)
      const total = this.deps.store
        .listSetDocuments(setId)
        .filter((linked) => linked.id !== documentId)
        .reduce((sum, linked) => sum + linked.content.length, input.content.length)
      if (total > MAX_SET_DOCUMENTS) throw new Error(setDocumentsTooLongMessage(set.name))
    }
  }

  private summaryOf(set: PracticeSet): PracticeSetSummary {
    const scores = this.deps.store.listQuestions(set.id).map((question) => questionScore(this.deps.store.listAttempts(question.id)))
    return { set, score: setScore(scores), practiced: scores.filter((score) => score !== null).length, questionCount: scores.length }
  }

  private requireSet(id: number): PracticeSet {
    const set = this.deps.store.getSet(id)
    if (set === null) throw new Error('Set not found')
    return set
  }

  private requireDocument(id: number): PracticeDocument {
    const document = this.deps.store.getDocument(id)
    if (document === null) throw new Error(DOCUMENT_NOT_FOUND_MESSAGE)
    return document
  }

  private requireQuestion(id: number): PracticeQuestion {
    const question = this.deps.store.getQuestion(id)
    if (question === null) throw new Error('Question not found')
    return question
  }

  private nowIso(): string {
    return this.deps.now().toISOString()
  }
}
