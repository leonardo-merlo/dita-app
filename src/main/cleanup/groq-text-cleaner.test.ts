import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { GroqTextCleaner, acceptCleanedText } from './groq-text-cleaner'
import { EMPTY_CLEANUP_CONTEXT, STYLE_INSTRUCTIONS } from '../personalization/cleanup-prompt'

const CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions'
const server = setupServer()

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function completion(content: string): Record<string, unknown> {
  return {
    id: 'test',
    object: 'chat.completion',
    created: 0,
    model: 'test-model',
    choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }]
  }
}

function createCleaner(apiKey: string | null): GroqTextCleaner {
  return new GroqTextCleaner({ getApiKey: () => apiKey, getModel: () => 'test-model' })
}

describe('AI cleanup', () => {
  it('returns the cleaned text', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json(completion('Então, olá mundo.'))))
    await expect(createCleaner('gsk_test').clean('é então tipo olá mundo', EMPTY_CLEANUP_CONTEXT)).resolves.toBe('Então, olá mundo.')
  })

  it('returns the raw text when Groq fails', async () => {
    server.use(http.post(CHAT_URL, () => HttpResponse.json({ error: { message: 'down' } }, { status: 500 })))
    await expect(createCleaner('gsk_test').clean('texto cru', EMPTY_CLEANUP_CONTEXT)).resolves.toBe('texto cru')
  })

  it('returns the raw text without an API key', async () => {
    await expect(createCleaner(null).clean('texto cru', EMPTY_CLEANUP_CONTEXT)).resolves.toBe('texto cru')
  })

  it('sends the style instruction in the system prompt', async () => {
    let systemPrompt = ''
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        const body = (await request.json()) as { messages: Array<{ role: string; content: string }> }
        systemPrompt = body.messages[0]?.content ?? ''
        return HttpResponse.json(completion('Olá.'))
      })
    )
    await createCleaner('gsk_test').clean('olá', { ...EMPTY_CLEANUP_CONTEXT, style: 'formal' })
    expect(systemPrompt).toContain(STYLE_INSTRUCTIONS.formal)
  })

  it('wraps the raw text in dictation tags for the user message', async () => {
    let userMessage = ''
    server.use(
      http.post(CHAT_URL, async ({ request }) => {
        const body = (await request.json()) as { messages: Array<{ role: string; content: string }> }
        userMessage = body.messages[1]?.content ?? ''
        return HttpResponse.json(completion('Olá.'))
      })
    )
    await createCleaner('gsk_test').clean('olá', EMPTY_CLEANUP_CONTEXT)
    expect(userMessage).toBe('<dictation>\nolá\n</dictation>')
  })
})

describe('cleaned text guard', () => {
  it('rejects an empty answer', () => {
    expect(acceptCleanedText('texto cru', '  ')).toBe('texto cru')
  })

  it('rejects an answer much longer than the input', () => {
    expect(acceptCleanedText('oi', 'Claro! Aqui está uma resposta longa sobre o assunto.')).toBe('oi')
  })

  it('strips echoed dictation tags', () => {
    expect(acceptCleanedText('olá mundo', '<dictation>Olá, mundo.</dictation>')).toBe('Olá, mundo.')
  })

  it('rejects an answer under 30% of a long input', () => {
    const raw = 'a'.repeat(100)
    expect(acceptCleanedText(raw, 'Resumo curto.')).toBe(raw)
  })

  it('accepts a short answer for a short input', () => {
    expect(acceptCleanedText('é tipo oi', 'Oi.')).toBe('Oi.')
  })

  it('accepts an answer at 30% of a long input', () => {
    const raw = 'a'.repeat(100)
    const cleaned = 'b'.repeat(30)
    expect(acceptCleanedText(raw, cleaned)).toBe(cleaned)
  })
})
