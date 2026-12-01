import { describe, expect, it } from 'vitest'
import { MAX_COACH_FOCUS, MAX_COACH_MESSAGE, MAX_COACH_METHOD, MAX_COACH_NAME } from '@shared/coaches'
import { toCoachId, toCoachInput, toMessageText, toOptionalSetId } from './personal-coach-validation'

function input(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { name: '  Story   coach ', focus: ' Stories ', method: ' You are a storytelling coach. ', ...overrides }
}

describe('validating a coach', () => {
  it('trims the fields and collapses spaces in the name', () => {
    expect(toCoachInput(input())).toEqual({ name: 'Story coach', focus: 'Stories', method: 'You are a storytelling coach.' })
  })

  it('accepts an empty focus', () => {
    expect(toCoachInput(input({ focus: undefined })).focus).toBe('')
  })

  it('throws without a name', () => {
    expect(() => toCoachInput(input({ name: '   ' }))).toThrow(`The name must have 1–${MAX_COACH_NAME} characters`)
  })

  it('throws when the name is too long', () => {
    expect(() => toCoachInput(input({ name: 'a'.repeat(MAX_COACH_NAME + 1) }))).toThrow('The name must have')
  })

  it('throws when the focus is too long', () => {
    expect(() => toCoachInput(input({ focus: 'a'.repeat(MAX_COACH_FOCUS + 1) }))).toThrow('The focus must have')
  })

  it('throws without a method', () => {
    expect(() => toCoachInput(input({ method: '' }))).toThrow('The method must have 1–20,000 characters')
  })

  it('throws when the method is too long', () => {
    expect(() => toCoachInput(input({ method: 'a'.repeat(MAX_COACH_METHOD + 1) }))).toThrow('The method must have')
  })

  it('throws when the input is not an object', () => {
    expect(() => toCoachInput('coach')).toThrow('Invalid coach')
  })
})

describe('validating a message', () => {
  it('trims the text', () => {
    expect(toMessageText('  Oi  ')).toBe('Oi')
  })

  it('throws for an empty or too long message', () => {
    expect(() => toMessageText(' ')).toThrow('The message must have')
    expect(() => toMessageText('a'.repeat(MAX_COACH_MESSAGE + 1))).toThrow('The message must have')
  })
})

describe('validating ids', () => {
  it('throws for an id that is not a positive integer', () => {
    expect(() => toCoachId('1')).toThrow('Invalid coach id')
  })

  it('treats a missing set as no context', () => {
    expect(toOptionalSetId(null)).toBeNull()
  })

  it('throws for an invalid set id', () => {
    expect(() => toOptionalSetId(-2)).toThrow('Invalid set id')
  })
})
