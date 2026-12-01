import Groq from 'groq-sdk'
import { delay, http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { MissingApiKeyError } from '../transcription/transcriber'
import { GroqTextTransformer } from './groq-text-transformer'
import { buildTransformPrompt } from './transform-prompt'

const CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

interface ChatBody {
  model: string
  messages: Array<{ role: string; content: string }>
}

function completion(content: string, finishReason: string = 'stop'): Record<string, unknown> {
  return {
    id: 'test',
    object: 'chat.completion',
    created: 0,
    model: 'transform-model',
    choices: [{ index: 0, finish_reason: finishReason, message: { role: 'assistant', content } }]
  }
}

function createTransformer(apiKey: string | null, timeoutMs?: number): GroqTextTransformer {
  return new GroqTextTransformer({ getApiKey: () => apiKey, getModel: () => 'transform-model', timeoutMs })
}

describe('transforming text with Groq', () => {
  it('returns the answer without tags', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('<text>Short.</text>'))))
    await expect(createTransformer('gsk_test').transform('A long text.', 'Make it shorter.')).resolves.toBe('Short.')
  })

  it('sends the transform model, the system prompt and the wrapped text', async () => {
    let body: ChatBody | null = null
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        body = (await request.json()) as ChatBody
        return HttpResponse.json(completion('Short.'))
      })
    )
    await createTransformer('gsk_test').transform('A long text.', 'Make it shorter.')
    expect(body).toMatchObject({
      model: 'transform-model',
      temperature: 0,
      messages: [
        { role: 'system', content: buildTransformPrompt('Make it shorter.') },
        { role: 'user', content: '<text>\nA long text.\n</text>' }
      ]
    })
  })

  it('allows an answer much longer than the text', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('x'.repeat(500)))))
    await expect(createTransformer('gsk_test').transform('hi', 'Expand.')).resolves.toHaveLength(500)
  })

  it('throws on an empty answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('  <text></text> '))))
    await expect(createTransformer('gsk_test').transform('hi', 'Expand.')).rejects.toThrow('The model returned an empty answer')
  })

  it('throws without retrying when Groq fails', async () => {
    let requests = 0
    server.use(
      http.post(CHAT_URL, () => {
        requests += 1
        return HttpResponse.json({ error: { message: 'down' } }, { status: 500 })
      })
    )
    await expect(createTransformer('gsk_test').transform('hi', 'Expand.')).rejects.toThrow()
    expect(requests).toBe(1)
  })

  it('throws when Groq takes longer than the timeout', async () => {
    server.use(
      http.post(CHAT_URL, async () => {
        await delay(500)
        return HttpResponse.json(completion('Short.'))
      })
    )
    await expect(createTransformer('gsk_test', 50).transform('hi', 'Expand.')).rejects.toBeInstanceOf(Groq.APIConnectionTimeoutError)
  })

  it('throws when the model stopped before finishing the answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('A cut-off', 'length'))))
    await expect(createTransformer('gsk_test').transform('hi', 'Expand.')).rejects.toThrow('The model stopped before finishing the answer')
  })

  it('throws a missing key error without an API key', async () => {
    await expect(createTransformer(null).transform('hi', 'Expand.')).rejects.toBeInstanceOf(MissingApiKeyError)
  })
})
