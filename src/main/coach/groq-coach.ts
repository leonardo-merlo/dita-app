import Groq from 'groq-sdk'
import { MissingApiKeyError } from '../transcription/transcriber'
import { COACH_SCHEMA } from './coach-prompt'
import { InvalidCoachAnswerError } from './coach-validation'

export const COACH_FAILED_MESSAGE = 'Could not get a review. Try again.'
const COACH_TIMEOUT_MS = 60_000
const COACH_MAX_COMPLETION_TOKENS = 8_000

export interface CoachModel {
  review(system: string, user: string): Promise<unknown>
}

export class GroqCoach implements CoachModel {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string; timeoutMs?: number }) {}

  async review(system: string, user: string): Promise<unknown> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()
    const client = new Groq({ apiKey, timeout: this.options.timeoutMs ?? COACH_TIMEOUT_MS, maxRetries: 0 })
    let content = ''
    try {
      const completion = await client.chat.completions.create({
        model: this.options.getModel(),
        temperature: 0.3,
        // gpt-oss counts its reasoning in the completion budget; low effort leaves room for the review JSON.
        reasoning_effort: 'low',
        max_completion_tokens: COACH_MAX_COMPLETION_TOKENS,
        response_format: { type: 'json_schema', json_schema: { name: 'coach_review', schema: COACH_SCHEMA } },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
      const choice = completion.choices[0]
      if (choice?.finish_reason === 'length') throw new Error('The model stopped before finishing the answer')
      content = choice?.message?.content ?? ''
    } catch (error) {
      throw new Error(COACH_FAILED_MESSAGE, { cause: error })
    }
    try {
      return JSON.parse(content) as unknown
    } catch {
      throw new InvalidCoachAnswerError()
    }
  }
}
