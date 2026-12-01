import { describe, expect, it } from 'vitest'
import { countWords, messageOf } from './text'

describe('word counting', () => {
  it('counts words separated by any whitespace', () => {
    expect(countWords('olá  mundo\nde novo')).toBe(4)
  })

  it('returns zero for blank text', () => {
    expect(countWords('   ')).toBe(0)
  })
})

describe('error messages', () => {
  it('reads the message of an Error', () => {
    expect(messageOf(new Error('boom'))).toBe('boom')
  })

  it('stringifies anything else', () => {
    expect(messageOf(42)).toBe('42')
  })

  it('strips the Electron IPC wrapper from invoked errors', () => {
    const wrapped = new Error("Error invoking remote method 'history:retry': Error: Finish the current dictation before retrying")
    expect(messageOf(wrapped)).toBe('Finish the current dictation before retrying')
  })
})
