import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { GroqTranscriber, uploadTimeoutMs } from './groq-transcriber'
import { MissingApiKeyError } from './transcriber'

const TRANSCRIPTIONS_URL = 'https://api.groq.com/openai/v1/audio/transcriptions'
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const wav = Buffer.from('fake-wav')
const options = { language: 'pt', durationMs: 3000 }

describe('Groq transcription', () => {
  it('returns trimmed text tagged with the groq engine', async () => {
    server.use(http.post(TRANSCRIPTIONS_URL, () => HttpResponse.json({ text: '  olá mundo  ' })))
    const transcriber = new GroqTranscriber({ getApiKey: () => 'gsk_test' })
    await expect(transcriber.transcribe(wav, options)).resolves.toEqual({ text: 'olá mundo', engine: 'groq' })
  })

  it('sends the language and the turbo model', async () => {
    let sent: { language: unknown; model: unknown } | null = null
    server.use(
      http.post(TRANSCRIPTIONS_URL, async ({ request }) => {
        const form = await request.formData()
        sent = { language: form.get('language'), model: form.get('model') }
        return HttpResponse.json({ text: 'ok' })
      })
    )
    await new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, options)
    expect(sent).toEqual({ language: 'pt', model: 'whisper-large-v3-turbo' })
  })

  it('sends the vocabulary prompt', async () => {
    let prompt: unknown = null
    server.use(
      http.post(TRANSCRIPTIONS_URL, async ({ request }) => {
        prompt = (await request.formData()).get('prompt')
        return HttpResponse.json({ text: 'ok' })
      })
    )
    await new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, { ...options, prompt: 'Supabase, Claude' })
    expect(prompt).toBe('Supabase, Claude')
  })

  it('omits the prompt when there is none', async () => {
    let prompt: unknown = 'unset'
    server.use(
      http.post(TRANSCRIPTIONS_URL, async ({ request }) => {
        prompt = (await request.formData()).get('prompt')
        return HttpResponse.json({ text: 'ok' })
      })
    )
    await new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, options)
    expect(prompt).toBeNull()
  })

  it('retries once without the prompt when Groq rejects the request', async () => {
    const prompts: unknown[] = []
    server.use(
      http.post(TRANSCRIPTIONS_URL, async ({ request }) => {
        const prompt = (await request.formData()).get('prompt')
        prompts.push(prompt)
        return prompt === null
          ? HttpResponse.json({ text: 'sem prompt' })
          : HttpResponse.json({ error: { message: 'prompt too long' } }, { status: 400 })
      })
    )
    const result = await new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, { ...options, prompt: 'x' })
    expect(result.text).toBe('sem prompt')
    expect(prompts).toEqual(['x', null])
  })

  it('does not retry a rejected request that had no prompt', async () => {
    let calls = 0
    server.use(
      http.post(TRANSCRIPTIONS_URL, () => {
        calls++
        return HttpResponse.json({ error: { message: 'bad audio' } }, { status: 400 })
      })
    )
    await expect(new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, options)).rejects.toThrow()
    expect(calls).toBe(1)
  })

  it('does not retry a server error when a prompt was sent', async () => {
    let calls = 0
    server.use(
      http.post(TRANSCRIPTIONS_URL, () => {
        calls++
        return HttpResponse.json({ error: { message: 'boom' } }, { status: 500 })
      })
    )
    await expect(
      new GroqTranscriber({ getApiKey: () => 'gsk_test' }).transcribe(wav, { ...options, prompt: 'x' })
    ).rejects.toThrow()
    expect(calls).toBe(1)
  })

  it('throws MissingApiKeyError without a key', async () => {
    const transcriber = new GroqTranscriber({ getApiKey: () => null })
    await expect(transcriber.transcribe(wav, options)).rejects.toBeInstanceOf(MissingApiKeyError)
  })

  it('throws when Groq returns a server error', async () => {
    server.use(http.post(TRANSCRIPTIONS_URL, () => HttpResponse.json({ error: { message: 'down' } }, { status: 500 })))
    const transcriber = new GroqTranscriber({ getApiKey: () => 'gsk_test' })
    await expect(transcriber.transcribe(wav, options)).rejects.toThrow()
  })
})

describe('upload timeout', () => {
  it('waits at least 30 seconds for short recordings', () => {
    expect(uploadTimeoutMs(2000)).toBe(32_000)
  })

  it('gives a 2.5-minute recording over 3 minutes on a slow connection', () => {
    expect(uploadTimeoutMs(152_576)).toBe(182_576)
  })

  it('stops growing at 15 minutes', () => {
    expect(uploadTimeoutMs(60 * 60_000)).toBe(15 * 60_000)
  })
})
