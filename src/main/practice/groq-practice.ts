import Groq from 'groq-sdk'
import { MissingApiKeyError } from '../transcription/transcriber'
import { PRACTICE_SCHEMA } from './practice-prompt'
import { InvalidPracticeAnswerError } from './practice-validation'

export const PRACTICE_FAILED_MESSAGE = 'Could not score this answer. Try again.'
const PRACTICE_TIMEOUT_MS = 60_000
const PRACTICE_MAX_COMPLETION_TOKENS = 8_000

export interface PracticeModel {
  score(system: string, user: string): Promise<unknown>
}

export class GroqPractice implements PracticeModel {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string; timeoutMs?: number }) {}

  async score(system: string, user: string): Promise<unknown> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()
    const client = new Groq({ apiKey, timeout: this.options.timeoutMs ?? PRACTICE_TIMEOUT_MS, maxRetries: 0 })
    let content = ''
    try {
      const completion = await client.chat.completions.create({
        model: this.options.getModel(),
        temperature: 0.3,
        // gpt-oss counts its reasoning in the completion budget; low effort leaves room for the long feedback JSON.
        reasoning_effort: 'low',
        max_completion_tokens: PRACTICE_MAX_COMPLETION_TOKENS,
        response_format: { type: 'json_schema', json_schema: { name: 'practice_feedback', schema: PRACTICE_SCHEMA } },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user }
        ]
      })
      const choice = completion.choices[0]
      if (choice?.finish_reason === 'length') throw new Error('The model stopped before finishing the answer')
      content = choice?.message?.content ?? ''
    } catch (error) {
      throw new Error(PRACTICE_FAILED_MESSAGE, { cause: error })
    }
    try {
      return JSON.parse(content) as unknown
    } catch {
      throw new InvalidPracticeAnswerError()
    }
  }
}
