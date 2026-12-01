import type { DictionaryInput, SnippetInput } from '@shared/types'
import { normalizeKey } from './normalize'

export const MAX_PHRASE_LENGTH = 100
export const MAX_EXPANSION_LENGTH = 2_000

export class ValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ValidationError'
  }
}

export function fieldsOf(input: unknown): Record<string, unknown> {
  return typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : {}
}

export function requiredText(value: unknown, label: string, maxLength: number): string {
  const text = typeof value === 'string' ? value.trim() : ''
  if (text === '') throw new ValidationError(`${label} cannot be empty`)
  if (text.length > maxLength) throw new ValidationError(`${label} must be at most ${maxLength} characters`)
  return text
}

function matchablePhrase(value: unknown, label: string): string {
  const text = requiredText(value, label, MAX_PHRASE_LENGTH)
  if (!/[\p{L}\p{N}]/u.test(normalizeKey(text))) throw new ValidationError(`${label} needs at least one letter or number`)
  return text
}

export function validateDictionaryInput(input: unknown): DictionaryInput {
  const fields = fieldsOf(input)
  const phrase = matchablePhrase(fields['phrase'], 'Word')
  const rawReplacement = fields['replacement']
  if (rawReplacement !== undefined && rawReplacement !== null && typeof rawReplacement !== 'string') {
    throw new ValidationError('Replacement must be text')
  }
  const replacement = typeof rawReplacement === 'string' ? rawReplacement.trim() : ''
  return { phrase, replacement: replacement === '' ? null : requiredText(replacement, 'Replacement', MAX_PHRASE_LENGTH) }
}

export function validateSnippetInput(input: unknown): SnippetInput {
  const fields = fieldsOf(input)
  return {
    trigger: matchablePhrase(fields['trigger'], 'Trigger'),
    expansion: requiredText(fields['expansion'], 'Expansion', MAX_EXPANSION_LENGTH)
  }
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Error && error.message.includes('UNIQUE constraint failed')
}
