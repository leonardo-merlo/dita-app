import { messageOf } from '@shared/text'
import type { TransformTryResult } from '@shared/types'
import { ValidationError } from '../personalization/validation'
import type { TextTransformer } from './groq-text-transformer'
import { API_KEY_MESSAGE, SELECTION_TOO_LONG_MESSAGE, isApiKeyError } from './transform-errors'
import { MAX_SELECTION_LENGTH, validateTransformPrompt } from './transform-validation'

export async function tryTransform(transformer: TextTransformer, prompt: unknown, text: unknown): Promise<TransformTryResult> {
  let instruction: string
  try {
    instruction = validateTransformPrompt(prompt)
  } catch (error) {
    if (error instanceof ValidationError) return { ok: false, error: error.message }
    throw error
  }
  const input = typeof text === 'string' ? text.trim() : ''
  if (input === '') return { ok: false, error: 'Type some text to try' }
  if (input.length > MAX_SELECTION_LENGTH) return { ok: false, error: SELECTION_TOO_LONG_MESSAGE }
  try {
    return { ok: true, text: await transformer.transform(input, instruction) }
  } catch (error) {
    return { ok: false, error: isApiKeyError(error) ? API_KEY_MESSAGE : `Transform failed: ${messageOf(error)}` }
  }
}
