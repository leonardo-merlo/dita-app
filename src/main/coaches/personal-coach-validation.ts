import { MAX_COACH_FOCUS, MAX_COACH_MESSAGE, MAX_COACH_METHOD, MAX_COACH_NAME, type PersonalCoachInput } from '@shared/coaches'

function textInput(value: unknown, label: string, min: number, max: number): string {
  if (typeof value !== 'string') throw new Error(`Invalid ${label}`)
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) throw new Error(`The ${label} must have ${min}–${max.toLocaleString('en-US')} characters`)
  return trimmed
}

export function toCoachInput(value: unknown): PersonalCoachInput {
  if (typeof value !== 'object' || value === null) throw new Error('Invalid coach')
  const input = value as Record<string, unknown>
  const name: unknown = input['name']
  return {
    name: textInput(typeof name === 'string' ? name.replace(/\s+/g, ' ') : name, 'name', 1, MAX_COACH_NAME),
    focus: textInput(input['focus'] ?? '', 'focus', 0, MAX_COACH_FOCUS),
    method: textInput(input['method'], 'method', 1, MAX_COACH_METHOD)
  }
}

export function toMessageText(value: unknown): string {
  return textInput(value, 'message', 1, MAX_COACH_MESSAGE)
}

export function toCoachId(value: unknown, label = 'coach'): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value <= 0) throw new Error(`Invalid ${label} id`)
  return value
}

export function toOptionalSetId(value: unknown): number | null {
  return value === null || value === undefined ? null : toCoachId(value, 'set')
}
