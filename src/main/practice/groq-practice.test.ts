import { delay, http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { INVALID_ANSWER_MESSAGE } from '../coach/coach-validation'
import { MissingApiKeyError } from '../transcription/transcriber'
import { GroqPractice, PRACTICE_FAILED_MESSAGE } from './groq-practice'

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

function createModel(apiKey: string | null, timeoutMs?: number): GroqPractice {
  return new GroqPractice({ getApiKey: () => apiKey, getModel: () => 'coach-model', timeoutMs })
}

describe('asking Groq to score an answer', () => {
  it('returns the parsed JSON answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('{"summary":"ok"}'))))
    await expect(createModel('gsk_test').score('system', 'user')).resolves.toEqual({ summary: 'ok' })
  })

  it('sends the model, the practice schema and both messages', async () => {
    let body: unknown = null
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(completion('{}'))
      })
    )
    await createModel('gsk_test').score('system', 'user')
    expect(body).toMatchObject({
      model: 'coach-model',
      response_format: { type: 'json_schema', json_schema: { name: 'practice_feedback' } },
      messages: [
        { role: 'system', content: 'system' },
        { role: 'user', content: 'user' }
      ]
    })
  })
})

describe('leaving room for the answer', () => {
  it('asks for low reasoning and a completion budget for the JSON', async () => {
    let body: unknown = null
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(completion('{}'))
      })
    )
    await createModel('gsk_test').score('system', 'user')
    expect(body).toMatchObject({ reasoning_effort: 'low', max_completion_tokens: 8_000 })
  })
})

describe('failing to score', () => {
  it('throws a missing key error without calling Groq', async () => {
    await expect(createModel(null).score('s', 'u')).rejects.toBeInstanceOf(MissingApiKeyError)
  })

  it('reports a Groq error once, without retrying', async () => {
    let calls = 0
    server.use(
      http.post(CHAT_URL, () => {
        calls++
        return HttpResponse.json({ error: { message: 'boom' } }, { status: 500 })
      })
    )
    await expect(createModel('gsk_test').score('s', 'u')).rejects.toThrow(PRACTICE_FAILED_MESSAGE)
    expect(calls).toBe(1)
  })

  it('reports an answer cut by the length limit', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('{"summary":', 'length'))))
    await expect(createModel('gsk_test').score('s', 'u')).rejects.toThrow(PRACTICE_FAILED_MESSAGE)
  })

  it('reports content that is not JSON as an invalid answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('not json'))))
    await expect(createModel('gsk_test').score('s', 'u')).rejects.toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('reports empty content as an invalid answer', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion(''))))
    await expect(createModel('gsk_test').score('s', 'u')).rejects.toThrow(INVALID_ANSWER_MESSAGE)
  })

  it('gives up after the timeout', async () => {
    server.use(
      http.post(CHAT_URL, async () => {
        await delay(500)
        return HttpResponse.json(completion('{}'))
      })
    )
    await expect(createModel('gsk_test', 50).score('s', 'u')).rejects.toThrow(PRACTICE_FAILED_MESSAGE)
  })
})
