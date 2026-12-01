import Groq from 'groq-sdk'
import { buildCleanupPrompt, type CleanupContext } from '../personalization/cleanup-prompt'

export interface TextCleaner {
  clean(raw: string, context: CleanupContext): Promise<string>
}

const CLEANUP_TIMEOUT_MS = 8_000

export function acceptCleanedText(raw: string, cleaned: string | null | undefined): string {
  const candidate = (cleaned ?? '').replace(/<\/?dictation>/g, '').trim()
  if (candidate === '' || candidate.length > raw.length * 2 + 20) return raw
  if (raw.length >= 40 && candidate.length < raw.length * 0.3) return raw
  return candidate
}

export class GroqTextCleaner implements TextCleaner {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string }) {}

  async clean(raw: string, context: CleanupContext): Promise<string> {
    const apiKey = this.options.getApiKey()
    if (!apiKey || raw.trim() === '') return raw
    try {
      const client = new Groq({ apiKey, timeout: CLEANUP_TIMEOUT_MS, maxRetries: 0 })
      const completion = await client.chat.completions.create({
        model: this.options.getModel(),
        temperature: 0,
        messages: [
          { role: 'system', content: buildCleanupPrompt(context) },
          { role: 'user', content: `<dictation>\n${raw}\n</dictation>` }
        ]
      })
      return acceptCleanedText(raw, completion.choices[0]?.message?.content)
    } catch {
      return raw
    }
  }
}
