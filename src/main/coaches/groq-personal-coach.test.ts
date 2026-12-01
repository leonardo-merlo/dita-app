import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { MissingApiKeyError } from '../transcription/transcriber'
import { CHAT_FAILED_MESSAGE, EMPTY_REPLY_MESSAGE, GroqPersonalCoach } from './groq-personal-coach'

const CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function completion(content: string, finishReason: string = 'stop'): Record<string, unknown> {
  return {
    id: 'test',
    object: 'chat.completion',
    created: 0,
    model: 'coach-model',
    choices: [{ index: 0, finish_reason: finishReason, message: { role: 'assistant', content } }]
  }
}

function createModel(apiKey: string | null): GroqPersonalCoach {
  return new GroqPersonalCoach({ getApiKey: () => apiKey, getModel: () => 'coach-model' })
}

function captureBody(): { read: () => unknown } {
  let body: unknown = null
  server.use(
    http.post(CHAT_URL, async ({ request }) => {
      body = await request.json()
      return HttpResponse.json(completion('Pause first.'))
    })
  )
  return { read: () => body }
}

describe('replying in the chat', () => {
  it('returns the trimmed reply', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('  Pause first.  '))))
    await expect(createModel('gsk_test').reply('system', [{ role: 'user', content: 'oi' }])).resolves.toBe('Pause first.')
  })

  it('sends the coach model, the system prompt and the turns in order', async () => {
    const body = captureBody()
    await createModel('gsk_test').reply('method', [
      { role: 'user', content: 'oi' },
      { role: 'assistant', content: 'olá' },
      { role: 'user', content: 'e agora?' }
    ])
    expect(body.read()).toMatchObject({
      model: 'coach-model',
      messages: [
        { role: 'system', content: 'method' },
        { role: 'user', content: 'oi' },
        { role: 'assistant', content: 'olá' },
        { role: 'user', content: 'e agora?' }
      ]
    })
  })
})

describe('commenting on a practice answer', () => {
  it('sends the comment prompt as one user message', async () => {
    const body = captureBody()
    await createModel('gsk_test').commentOnAnswer(
      { name: 'Vinh Giang', method: 'Você é Vinh Giang.' },
      { question: 'Q', answer: 'A', score: 50, summary: null, language: 'en' }
    )
    expect(body.read()).toMatchObject({ messages: [{ role: 'system' }, { role: 'user', content: expect.stringContaining('<answer>\nA\n</answer>') }] })
  })
})

describe('failing a reply', () => {
  it('throws a missing key error without calling Groq', async () => {
    await expect(createModel(null).reply('s', [])).rejects.toBeInstanceOf(MissingApiKeyError)
  })

  it('reports a Groq error', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json({ error: { message: 'boom' } }, { status: 500 })))
    await expect(createModel('gsk_test').reply('s', [])).rejects.toThrow(CHAT_FAILED_MESSAGE)
  })

  it('reports an answer cut by the length limit', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('Pause', 'length'))))
    await expect(createModel('gsk_test').reply('s', [])).rejects.toThrow(CHAT_FAILED_MESSAGE)
  })

  it('reports an empty reply', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('   '))))
    await expect(createModel('gsk_test').reply('s', [])).rejects.toThrow(EMPTY_REPLY_MESSAGE)
  })
})
