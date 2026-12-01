import type { TransformInput } from '@shared/types'
import { normalizeKey } from '../personalization/normalize'
import { ValidationError, fieldsOf, requiredText } from '../personalization/validation'

export const MAX_TRANSFORM_NAME_LENGTH = 60
export const MAX_TRANSFORM_PROMPT_LENGTH = 4_000
export const MAX_SELECTION_LENGTH = 10_000

export function validateTransformPrompt(value: unknown): string {
  return requiredText(value, 'Prompt', MAX_TRANSFORM_PROMPT_LENGTH)
}

function validateShortcut(value: unknown): number | null {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 9) {
    throw new ValidationError('Shortcut must be Ctrl+Alt+1 to Ctrl+Alt+9')
  }
  return value
}

export function validateTransformInput(input: unknown): TransformInput {
  const fields = fieldsOf(input)
  const name = requiredText(fields['name'], 'Name', MAX_TRANSFORM_NAME_LENGTH)
  if (!/[\p{L}\p{N}]/u.test(normalizeKey(name))) throw new ValidationError('Name needs at least one letter or number')
  return { name, prompt: validateTransformPrompt(fields['prompt']), shortcut: validateShortcut(fields['shortcut']) }
}
