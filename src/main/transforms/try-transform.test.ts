import { describe, expect, it } from 'vitest'
import { MissingApiKeyError } from '../transcription/transcriber'
import type { TextTransformer } from './groq-text-transformer'
import { tryTransform } from './try-transform'

const echo: TextTransformer = { transform: async (text, instruction) => `${instruction}|${text}` }

describe('trying a transform', () => {
  it('returns the transformed text', async () => {
    await expect(tryTransform(echo, ' Shorter. ', ' hello ')).resolves.toEqual({ ok: true, text: 'Shorter.|hello' })
  })

  it('asks for text when the text is empty', async () => {
    await expect(tryTransform(echo, 'Shorter.', '   ')).resolves.toEqual({ ok: false, error: 'Type some text to try' })
  })

  it('rejects text over 10,000 characters', async () => {
    await expect(tryTransform(echo, 'Shorter.', 'x'.repeat(10_001))).resolves.toEqual({
      ok: false,
      error: 'Selection too long (max 10,000 characters)'
    })
  })

  it('rejects an empty prompt', async () => {
    await expect(tryTransform(echo, '', 'hello')).resolves.toEqual({ ok: false, error: 'Prompt cannot be empty' })
  })

  it('points to settings when the key is missing', async () => {
    const failing: TextTransformer = {
      transform: async () => {
        throw new MissingApiKeyError()
      }
    }
    await expect(tryTransform(failing, 'Shorter.', 'hello')).resolves.toEqual({ ok: false, error: 'Check your Groq API key in Settings' })
  })

  it('reports other failures with their reason', async () => {
    const failing: TextTransformer = {
      transform: async () => {
        throw new Error('timeout')
      }
    }
    await expect(tryTransform(failing, 'Shorter.', 'hello')).resolves.toEqual({ ok: false, error: 'Transform failed: timeout' })
  })

  it('rejects non-text values', async () => {
    await expect(tryTransform(echo, 5, 'hello')).resolves.toEqual({ ok: false, error: 'Prompt cannot be empty' })
  })
})
