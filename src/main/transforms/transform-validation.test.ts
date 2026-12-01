import { describe, expect, it } from 'vitest'
import { ValidationError } from '../personalization/validation'
import { validateTransformInput } from './transform-validation'

describe('transform input', () => {
  it('trims the name and prompt', () => {
    expect(validateTransformInput({ name: '  Polish ', prompt: ' Fix it. ', shortcut: 1 })).toEqual({
      name: 'Polish',
      prompt: 'Fix it.',
      shortcut: 1
    })
  })

  it('treats a missing shortcut as none', () => {
    expect(validateTransformInput({ name: 'Polish', prompt: 'Fix it.' }).shortcut).toBeNull()
  })

  it.each([0, 10, 1.5, '1'])('rejects shortcut %s', (shortcut) => {
    expect(() => validateTransformInput({ name: 'Polish', prompt: 'Fix it.', shortcut })).toThrow(ValidationError)
  })

  it('rejects a name longer than 60 characters', () => {
    expect(() => validateTransformInput({ name: 'x'.repeat(61), prompt: 'Fix it.' })).toThrow('Name must be at most 60 characters')
  })

  it('rejects a name without letters or numbers', () => {
    expect(() => validateTransformInput({ name: '...', prompt: 'Fix it.' })).toThrow('Name needs at least one letter or number')
  })

  it('rejects a prompt longer than 4,000 characters', () => {
    expect(() => validateTransformInput({ name: 'Polish', prompt: 'x'.repeat(4001) })).toThrow(ValidationError)
  })

  it('rejects a non-object input', () => {
    expect(() => validateTransformInput(null)).toThrow('Name cannot be empty')
  })
})
