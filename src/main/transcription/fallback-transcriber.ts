import Groq from 'groq-sdk'
import { messageOf } from '@shared/text'
import type { OptionalTranscriber, TranscribeOptions, Transcriber, TranscriptionResult } from './transcriber'

export function shouldFallBack(error: unknown): boolean {
  if (error instanceof Groq.APIConnectionError) return true
  if (error instanceof Groq.APIError) {
    return error.status === 429 || (error.status !== undefined && error.status >= 500)
  }
  return false
}

export class FallbackTranscriber implements Transcriber {
  constructor(
    private readonly primary: Transcriber,
    private readonly fallback: OptionalTranscriber
  ) {}

  async transcribe(wav: Buffer, options: TranscribeOptions): Promise<TranscriptionResult> {
    try {
      return await this.primary.transcribe(wav, options)
    } catch (primaryError) {
      if (!shouldFallBack(primaryError) || !this.fallback.isAvailable()) throw primaryError
      try {
        return await this.fallback.transcribe(wav, options)
      } catch (fallbackError) {
        throw new Error(`${messageOf(primaryError)} | Local fallback: ${messageOf(fallbackError)}`)
      }
    }
  }
}
