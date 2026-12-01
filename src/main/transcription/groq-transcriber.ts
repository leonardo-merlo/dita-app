import Groq, { toFile } from 'groq-sdk'
import {
  MissingApiKeyError,
  type TranscribeOptions,
  type Transcriber,
  type TranscriptionResult
} from './transcriber'

const DEFAULT_MODEL = 'whisper-large-v3-turbo'

const BASE_TIMEOUT_MS = 30_000
const MAX_TIMEOUT_MS = 15 * 60_000

// The WAV is uncompressed (~32 KB per second of audio), so on a weak connection the
// upload can take about as long as the recording itself.
export function uploadTimeoutMs(durationMs: number): number {
  return Math.min(MAX_TIMEOUT_MS, BASE_TIMEOUT_MS + Math.round(durationMs))
}

export class GroqTranscriber implements Transcriber {
  constructor(private readonly options: { getApiKey: () => string | null; model?: string }) {}

  async transcribe(wav: Buffer, { language, durationMs, prompt }: TranscribeOptions): Promise<TranscriptionResult> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()

    const client = new Groq({ apiKey, timeout: uploadTimeoutMs(durationMs), maxRetries: 0 })
    const send = async (promptText: string | undefined): Promise<string> => {
      const result = await client.audio.transcriptions.create({
        file: await toFile(wav, 'dictation.wav', { type: 'audio/wav' }),
        model: this.options.model ?? DEFAULT_MODEL,
        language,
        response_format: 'json',
        temperature: 0,
        ...(promptText ? { prompt: promptText } : {})
      })
      return result.text.trim()
    }
    try {
      return { text: await send(prompt), engine: 'groq' }
    } catch (error) {
      if (!prompt || !(error instanceof Groq.BadRequestError)) throw error
      return { text: await send(undefined), engine: 'groq' }
    }
  }
}
