import Groq from 'groq-sdk'
import { MissingApiKeyError } from '../transcription/transcriber'
import { buildAnswerCommentPrompt, type AnswerCommentInput, type ChatTurn, type CoachPersona } from './personal-coach-prompt'

export const CHAT_FAILED_MESSAGE = 'Could not get an answer from the coach. Try again.'
export const EMPTY_REPLY_MESSAGE = 'The coach returned an empty answer. Try again.'
const CHAT_TIMEOUT_MS = 60_000
const CHAT_MAX_COMPLETION_TOKENS = 4_000

export interface PersonalCoachModel {
  reply(system: string, turns: ChatTurn[]): Promise<string>
  commentOnAnswer(coach: CoachPersona, input: AnswerCommentInput): Promise<string>
}

export class GroqPersonalCoach implements PersonalCoachModel {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string; timeoutMs?: number }) {}

  async reply(system: string, turns: ChatTurn[]): Promise<string> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()
    const client = new Groq({ apiKey, timeout: this.options.timeoutMs ?? CHAT_TIMEOUT_MS, maxRetries: 0 })
    let content = ''
    try {
      const completion = await client.chat.completions.create({
        model: this.options.getModel(),
        temperature: 0.6,
        // gpt-oss counts its reasoning in the completion budget; low effort leaves room for the answer.
        reasoning_effort: 'low',
        max_completion_tokens: CHAT_MAX_COMPLETION_TOKENS,
        messages: [{ role: 'system', content: system }, ...turns]
      })
      const choice = completion.choices[0]
      if (choice?.finish_reason === 'length') throw new Error('The model stopped before finishing the answer')
      content = choice?.message?.content?.trim() ?? ''
    } catch (error) {
      throw new Error(CHAT_FAILED_MESSAGE, { cause: error })
    }
    if (content === '') throw new Error(EMPTY_REPLY_MESSAGE)
    return content
  }

  async commentOnAnswer(coach: CoachPersona, input: AnswerCommentInput): Promise<string> {
    const { system, user } = buildAnswerCommentPrompt(coach, input)
    return this.reply(system, [{ role: 'user', content: user }])
  }
}
