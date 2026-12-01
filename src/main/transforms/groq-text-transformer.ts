import Groq from 'groq-sdk'
import { MissingApiKeyError } from '../transcription/transcriber'
import { buildTransformPrompt, stripTextTags, wrapText } from './transform-prompt'

export interface TextTransformer {
  transform(text: string, instruction: string): Promise<string>
}

const TRANSFORM_TIMEOUT_MS = 30_000

export class GroqTextTransformer implements TextTransformer {
  constructor(private readonly options: { getApiKey: () => string | null; getModel: () => string; timeoutMs?: number }) {}

  async transform(text: string, instruction: string): Promise<string> {
    const apiKey = this.options.getApiKey()
    if (!apiKey) throw new MissingApiKeyError()
    const client = new Groq({ apiKey, timeout: this.options.timeoutMs ?? TRANSFORM_TIMEOUT_MS, maxRetries: 0 })
    const completion = await client.chat.completions.create({
      model: this.options.getModel(),
      temperature: 0,
      messages: [
        { role: 'system', content: buildTransformPrompt(instruction) },
        { role: 'user', content: wrapText(text) }
      ]
    })
    if (completion.choices[0]?.finish_reason === 'length') throw new Error('The model stopped before finishing the answer')
    const answer = stripTextTags(completion.choices[0]?.message?.content ?? '')
    if (answer === '') throw new Error('The model returned an empty answer')
    return answer
  }
}
