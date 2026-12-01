import Groq from 'groq-sdk'
import { describe, expect, it } from 'vitest'
import { FallbackTranscriber, shouldFallBack } from './fallback-transcriber'
import { MissingApiKeyError, type OptionalTranscriber, type Transcriber } from './transcriber'

const options = { language: 'pt', durationMs: 1000 }
const wav = Buffer.from('x')

const working: Transcriber = { transcribe: async () => ({ text: 'from groq', engine: 'groq' }) }
function failing(error: Error): Transcriber {
  return {
    transcribe: async () => {
      throw error
    }
  }
}

const broken = failing(new Groq.APIConnectionError({ message: 'network down' }))

function local(available: boolean, fails = false, calls: { count: number } = { count: 0 }): OptionalTranscriber {
  return {
    isAvailable: () => available,
    transcribe: async () => {
      calls.count += 1
      if (fails) throw new Error('model missing')
      return { text: 'from local', engine: 'local' }
    }
  }
}

describe('transcription fallback', () => {
  it('returns the primary result when it succeeds', async () => {
    const result = await new FallbackTranscriber(working, local(true)).transcribe(wav, options)
    expect(result.engine).toBe('groq')
  })

  it('uses the local engine when the primary fails', async () => {
    const result = await new FallbackTranscriber(broken, local(true)).transcribe(wav, options)
    expect(result.engine).toBe('local')
  })

  it('rethrows the primary error when local is not installed', async () => {
    await expect(new FallbackTranscriber(broken, local(false)).transcribe(wav, options)).rejects.toThrow('network down')
  })

  it('combines both errors when both engines fail', async () => {
    await expect(new FallbackTranscriber(broken, local(true, true)).transcribe(wav, options)).rejects.toThrow(
      'network down | Local fallback: model missing'
    )
  })

  it('falls back on a 503 from Groq', async () => {
    const unavailable = failing(new Groq.InternalServerError(503, {}, 'unavailable', new Headers()))
    const result = await new FallbackTranscriber(unavailable, local(true)).transcribe(wav, options)
    expect(result.engine).toBe('local')
  })

  it('rethrows a 401 without calling the local engine', async () => {
    const calls = { count: 0 }
    const rejected = failing(new Groq.AuthenticationError(401, {}, 'bad key', new Headers()))
    await expect(new FallbackTranscriber(rejected, local(true, false, calls)).transcribe(wav, options)).rejects.toBeInstanceOf(Groq.AuthenticationError)
    expect(calls.count).toBe(0)
  })

  it('rethrows a missing API key without calling the local engine', async () => {
    const calls = { count: 0 }
    const missing = failing(new MissingApiKeyError())
    await expect(new FallbackTranscriber(missing, local(true, false, calls)).transcribe(wav, options)).rejects.toBeInstanceOf(
      MissingApiKeyError
    )
    expect(calls.count).toBe(0)
  })
})

describe('fallback classification', () => {
  it('accepts connection timeouts and rate limits', () => {
    expect(shouldFallBack(new Groq.APIConnectionTimeoutError())).toBe(true)
    expect(shouldFallBack(new Groq.RateLimitError(429, {}, 'slow down', new Headers()))).toBe(true)
  })

  it('rejects client errors and unknown errors', () => {
    expect(shouldFallBack(new Groq.BadRequestError(400, {}, 'bad', new Headers()))).toBe(false)
    expect(shouldFallBack(new Error('boom'))).toBe(false)
  })
})
