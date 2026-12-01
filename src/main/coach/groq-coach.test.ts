import { delay, http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { MissingApiKeyError } from '../transcription/transcriber'
import { INVALID_ANSWER_MESSAGE } from './coach-validation'
import { COACH_FAILED_MESSAGE, GroqCoach } from './groq-coach'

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

function createCoach(apiKey: string | null, timeoutMs?: number): GroqCoach {
  return new GroqCoach({ getApiKey: () => apiKey, getModel: () => 'coach-model', timeoutMs })
}

describe('asking Groq for a review', () => {
  it('returns the parsed JSON answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('{"summary":"ok"}'))))
    await expect(createCoach('gsk_test').review('system', 'user')).resolves.toEqual({ summary: 'ok' })
  })

  it('sends the coach model, the JSON schema and both messages', async () => {
    let body: unknown = null
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(completion('{}'))
      })
    )
    await createCoach('gsk_test').review('system', 'user')
    expect(body).toMatchObject({
      model: 'coach-model',
      response_format: { type: 'json_schema', json_schema: { name: 'coach_review' } },
      messages: [
        { role: 'system', content: 'system' },
        { role: 'user', content: 'user' }
      ]
    })
  })
})

describe('leaving room for the review', () => {
  it('asks for low reasoning and a completion budget for the JSON', async () => {
    let body: unknown = null
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(completion('{}'))
      })
    )
    await createCoach('gsk_test').review('system', 'user')
    expect(body).toMatchObject({ reasoning_effort: 'low', max_completion_tokens: 8_000 })
  })
})

describe('failing a review', () => {
  it('throws a missing key error without calling Groq', async () => {
    await expect(createCoach(null).review('s', 'u')).rejects.toBeInstanceOf(MissingApiKeyError)
  })

  it('reports a Groq error once, without retrying', async () => {
    let calls = 0
    server.use(
      http.post(CHAT_URL, () => {
        calls++
        return HttpResponse.json({ error: { message: 'boom' } }, { status: 500 })
      })
    )
    await expect(createCoach('gsk_test').review('s', 'u')).rejects.toThrow(COACH_FAILED_MESSAGE)
    expect(calls).toBe(1)
  })

  it('reports an answer cut by the length limit', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('{"summary":', 'length'))))
    await expect(createCoach('gsk_test').review('s', 'u')).rejects.toThrow(COACH_FAILED_MESSAGE)
  })

  it('reports content that is not JSON as an invalid answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('not json'))))
    await expect(createCoach('gsk_test').review('s', 'u')).rejects.toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('reports empty content as an invalid answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion(''))))
    await expect(createCoach('gsk_test').review('s', 'u')).rejects.toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('keeps the original error as the cause', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('{"summary":', 'length'))))
    await expect(createCoach('gsk_test').review('s', 'u')).rejects.toMatchObject({ cause: { message: 'The model stopped before finishing the answer' } })
  })

  it('gives up after the timeout', async () => {
    server.use(
      http.post(CHAT_URL, async () => {
        await delay(500)
        return HttpResponse.json(completion('{}'))
      })
    )
    await expect(createCoach('gsk_test', 50).review('s', 'u')).rejects.toThrow(COACH_FAILED_MESSAGE)
  })
})
