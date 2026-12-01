import Groq from 'groq-sdk'
import { describe, expect, it } from 'vitest'
import { MissingApiKeyError } from '../transcription/transcriber'
import { isApiKeyError } from './transform-errors'

describe('API key errors', () => {
  it('recognizes a missing key', () => {
    expect(isApiKeyError(new MissingApiKeyError())).toBe(true)
  })

  it('recognizes a key Groq rejected', () => {
    expect(isApiKeyError(new Groq.AuthenticationError(401, {}, 'bad key', new Headers()))).toBe(true)
  })

  it('does not treat other errors as key errors', () => {
    expect(isApiKeyError(new Error('timeout'))).toBe(false)
  })
})
