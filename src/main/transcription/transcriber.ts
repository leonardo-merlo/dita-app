import type { Engine } from '@shared/types'

export interface TranscribeOptions {
  language: string
  durationMs: number
  prompt?: string
}

export interface TranscriptionResult {
  text: string
  engine: Engine
}

export interface Transcriber {
  transcribe(wav: Buffer, options: TranscribeOptions): Promise<TranscriptionResult>
}

export interface OptionalTranscriber extends Transcriber {
  isAvailable(): boolean
}

export class MissingApiKeyError extends Error {
  constructor() {
    super('Groq API key is not set')
    this.name = 'MissingApiKeyError'
  }
}
