import { MAX_COACHES, type PersonalCoach, type PersonalCoachMessage, type PersonalCoachView, type PracticeSetOption } from '@shared/coaches'
import { MissingApiKeyError } from '../transcription/transcriber'
import type { PersonalCoachModel } from './groq-personal-coach'
import { buildChatSystemPrompt, buildChatTurns, type AnswerCommentInput, type PracticeContext } from './personal-coach-prompt'
import type { PersonalCoachStore } from './personal-coach-store'
import { toCoachId, toCoachInput, toMessageText, toOptionalSetId } from './personal-coach-validation'

export const COACH_NOT_FOUND_MESSAGE = 'Coach not found'
export const SET_NOT_FOUND_MESSAGE = 'Practice set not found'
export const CHAT_NO_API_KEY_MESSAGE = 'Add your Groq API key in Settings'
export const TOO_MANY_COACHES_MESSAGE = `You can keep up to ${MAX_COACHES} coaches`

export interface PersonalCoachServiceDeps {
  store: PersonalCoachStore
  model: PersonalCoachModel
  hasApiKey: () => boolean
  listPracticeSets: () => PracticeSetOption[]
  readPracticeContext: (setId: number) => PracticeContext | null
  now: () => Date
}

export class PersonalCoachService {
  constructor(private readonly deps: PersonalCoachServiceDeps) {}

  list(): PersonalCoach[] {
    return this.deps.store.list()
  }

  view(rawId: unknown): PersonalCoachView {
    const coach = this.require(toCoachId(rawId))
    return {
      coach,
      messages: this.deps.store.listMessages(coach.id),
      practiceSets: this.deps.listPracticeSets(),
      hasApiKey: this.deps.hasApiKey()
    }
  }

  create(rawInput: unknown): PersonalCoach {
    const input = toCoachInput(rawInput)
    if (this.deps.store.count() >= MAX_COACHES) throw new Error(TOO_MANY_COACHES_MESSAGE)
    return this.deps.store.insert(input, this.deps.now().toISOString())
  }

  update(rawId: unknown, rawInput: unknown): PersonalCoach {
    const id = toCoachId(rawId)
    const updated = this.deps.store.update(id, toCoachInput(rawInput), this.deps.now().toISOString())
    if (updated === null) throw new Error(COACH_NOT_FOUND_MESSAGE)
    return updated
  }

  delete(rawId: unknown): void {
    this.deps.store.delete(toCoachId(rawId))
  }

  async send(rawId: unknown, rawText: unknown, rawSetId: unknown): Promise<PersonalCoachMessage[]> {
    const coach = this.require(toCoachId(rawId))
    const text = toMessageText(rawText)
    const setId = toOptionalSetId(rawSetId)
    const practice = setId === null ? null : this.deps.readPracticeContext(setId)
    if (setId !== null && practice === null) throw new Error(SET_NOT_FOUND_MESSAGE)
    const sentAt = this.deps.now().toISOString()
    const history = this.deps.store.listMessages(coach.id)
    let reply: string
    try {
      reply = await this.deps.model.reply(buildChatSystemPrompt(coach, practice), buildChatTurns(history, text))
    } catch (error) {
      if (error instanceof MissingApiKeyError) throw new Error(CHAT_NO_API_KEY_MESSAGE, { cause: error })
      throw error
    }
    if (this.deps.store.get(coach.id) === null) throw new Error(COACH_NOT_FOUND_MESSAGE)
    return this.deps.store.insertTurn(coach.id, [
      { role: 'user', text, createdAt: sentAt },
      { role: 'coach', text: reply, createdAt: this.deps.now().toISOString() }
    ])
  }

  /** For the practice screen: a 2–4 sentence comment on one answer, in this coach's method. */
  async commentOnAnswer(rawId: unknown, input: AnswerCommentInput): Promise<string> {
    const coach = this.require(toCoachId(rawId))
    try {
      return await this.deps.model.commentOnAnswer(coach, input)
    } catch (error) {
      if (error instanceof MissingApiKeyError) throw new Error(CHAT_NO_API_KEY_MESSAGE, { cause: error })
      throw error
    }
  }

  private require(id: number): PersonalCoach {
    const coach = this.deps.store.get(id)
    if (coach === null) throw new Error(COACH_NOT_FOUND_MESSAGE)
    return coach
  }
}
