import Groq from 'groq-sdk'
import { MissingApiKeyError } from '../transcription/transcriber'
import { MAX_SELECTION_LENGTH } from './transform-validation'

export const API_KEY_MESSAGE = 'Check your Groq API key in Settings'
export const SELECTION_TOO_LONG_MESSAGE = `Selection too long (max ${MAX_SELECTION_LENGTH.toLocaleString('en-US')} characters)`

export function isApiKeyError(error: unknown): boolean {
  return error instanceof MissingApiKeyError || error instanceof Groq.AuthenticationError
}
