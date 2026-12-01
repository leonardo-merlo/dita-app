import Groq from 'groq-sdk'
import type { NoteSummary } from '@shared/notes'
import { MissingApiKeyError } from '../transcription/transcriber'
import {
  buildCombinePrompt,
  buildPartPrompt,
  buildSummaryPrompt,
  buildTitlePrompt,
  cleanTitle,
  parseSummary,
  SUMMARY_SCHEMA,
  wrapPartNotes,
  wrapTranscript
} from './note-prompt'

export const SUMMARY_FAILED_MESSAGE = 'Could not summarize this note. Try again.'
const NOTE_TIMEOUT_MS = 60_000
const TITLE_MAX_COMPLETION_TOKENS = 1_000
// Kept low so the transcript plus the answer fits Groq's free tier of 8,000 tokens a minute.
const SUMMARY_MAX_COMPLETION_TOKENS = 4_000
const PART_MAX_COMPLETION_TOKENS = 3_000
// A long meeting sends one request per part; when Groq answers 429 the SDK waits for its retry-after.
const SUMMARY_MAX_RETRIES = 4

export interface NoteModel {
  title(transcript: string, language: string): Promise<string | null>
  summarize(transcript: string, language: string): Promise<NoteSummary>
  /** Short plain-text notes on one part of a long meeting. */
  notesForPart(part: string, language: string, index: number, total: number): Promise<string>
  /** Builds the summary of a long meeting from the notes of each part. */
  combine(partNotes: string[], language: string): Promise<NoteSummary>
}

interface CompleteRequest {
  system: string
  user: string
  maxTokens: number
  schema: Record<string, unknown> | null
  maxRetries: number
}

export class GroqNoteModel implements NoteModel {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string; timeoutMs?: number }) {}

  async title(transcript: string, language: string): Promise<string | null> {
    const content = await this.complete({ system: buildTitlePrompt(language), user: wrapTranscript(transcript), maxTokens: TITLE_MAX_COMPLETION_TOKENS, schema: null, maxRetries: 0 })
    return cleanTitle(content)
  }

  summarize(transcript: string, language: string): Promise<NoteSummary> {
    return this.summaryFrom(buildSummaryPrompt(language), wrapTranscript(transcript))
  }

  combine(partNotes: string[], language: string): Promise<NoteSummary> {
    return this.summaryFrom(buildCombinePrompt(language), wrapPartNotes(partNotes))
  }

  async notesForPart(part: string, language: string, index: number, total: number): Promise<string> {
    try {
      const request = { system: buildPartPrompt(language, index, total), user: wrapTranscript(part), maxTokens: PART_MAX_COMPLETION_TOKENS, schema: null, maxRetries: SUMMARY_MAX_RETRIES }
      return (await this.complete(request)).trim()
    } catch (error) {
      if (error instanceof MissingApiKeyError) throw error
      throw new Error(SUMMARY_FAILED_MESSAGE, { cause: error })
    }
  }

  private async summaryFrom(system: string, user: string): Promise<NoteSummary> {
    let content: string
    try {
      content = await this.complete({ system, user, maxTokens: SUMMARY_MAX_COMPLETION_TOKENS, schema: SUMMARY_SCHEMA, maxRetries: SUMMARY_MAX_RETRIES })
    } catch (error) {
      if (error instanceof MissingApiKeyError) throw error
      throw new Error(SUMMARY_FAILED_MESSAGE, { cause: error })
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(content)
    } catch {
      parsed = null
    }
    return parseSummary(parsed)
  }

  private async complete({ system, user, maxTokens, schema, maxRetries }: CompleteRequest): Promise<string> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()
    const client = new Groq({ apiKey, timeout: this.options.timeoutMs ?? NOTE_TIMEOUT_MS, maxRetries })
    const completion = await client.chat.completions.create({
      model: this.options.getModel(),
      temperature: 0.3,
      // gpt-oss counts its reasoning in the completion budget; low effort leaves room for the answer.
      reasoning_effort: 'low',
      max_completion_tokens: maxTokens,
      ...(schema ? { response_format: { type: 'json_schema' as const, json_schema: { name: 'note_summary', schema } } } : {}),
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user }
      ]
    })
    const choice = completion.choices[0]
    if (choice?.finish_reason === 'length') throw new Error('The model stopped before finishing the answer')
    return choice?.message?.content ?? ''
  }
}
