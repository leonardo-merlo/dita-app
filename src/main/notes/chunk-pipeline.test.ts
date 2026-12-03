import { describe, expect, it } from 'vitest'
import { encodeWav } from '@shared/wav'
import type { NoteSpeaker } from '@shared/notes'
import type { Transcriber } from '../transcription/transcriber'
import { ChunkPipeline, type AudioChunk } from './chunk-pipeline'
import type { NewSegment } from './note-store'

const RATE = 16_000

function wav(amplitude: number): Buffer {
  const samples = new Float32Array(RATE)
  for (let index = 0; index < samples.length; index++) samples[index] = amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
  return Buffer.from(encodeWav(samples, RATE))
}

function chunk(speaker: NoteSpeaker, startedMs: number, amplitude = 0.5): AudioChunk {
  return { speaker, startedMs, durationMs: 1_000, wav: wav(amplitude) }
}

function createPipeline(transcribe: Transcriber['transcribe']) {
  const segments: NewSegment[] = []
  const errors: unknown[] = []
  const pipeline = new ChunkPipeline({
    transcriber: { transcribe },
    getLanguage: () => 'pt',
    onSegment: (segment) => void segments.push(segment),
    log: (error) => void errors.push(error)
  })
  return { pipeline, segments, errors }
}

describe('turning chunks into segments', () => {
  it('labels each segment with its speaker and start time', async () => {
    const { pipeline, segments } = createPipeline(async () => ({ text: ' olá ', engine: 'groq' }))
    pipeline.push(chunk('others', 5_000))
    await pipeline.drain()
    expect(segments).toEqual([{ startedMs: 5_000, speaker: 'others', text: 'olá' }])
  })

  it('keeps arrival order when a later chunk finishes first', async () => {
    const delays = [30, 0]
    let call = 0
    const { pipeline, segments } = createPipeline(async () => {
      const index = call++
      await new Promise((resolve) => setTimeout(resolve, delays[index]))
      return { text: `chunk ${index}`, engine: 'groq' }
    })
    pipeline.push(chunk('me', 0))
    pipeline.push(chunk('others', 0))
    await pipeline.drain()
    expect(segments.map((segment) => segment.text)).toEqual(['chunk 0', 'chunk 1'])
  })

  it('sends the language from the settings', async () => {
    const languages: string[] = []
    const { pipeline } = createPipeline(async (_wav, options) => {
      languages.push(options.language)
      return { text: 'x', engine: 'groq' }
    })
    pipeline.push(chunk('me', 0))
    await pipeline.drain()
    expect(languages).toEqual(['pt'])
  })
})

describe('skipping chunks', () => {
  it('skips a silent chunk without calling the transcriber', async () => {
    let calls = 0
    const { pipeline, segments } = createPipeline(async () => {
      calls++
      return { text: 'Obrigado.', engine: 'groq' }
    })
    pipeline.push(chunk('me', 0, 0))
    await pipeline.drain()
    expect([calls, segments]).toEqual([0, []])
  })

  it('drops a chunk transcribed as empty text', async () => {
    const { pipeline, segments } = createPipeline(async () => ({ text: '   ', engine: 'groq' }))
    pipeline.push(chunk('me', 0))
    await pipeline.drain()
    expect(segments).toEqual([])
  })
})

describe('failing a chunk', () => {
  it('logs the error and keeps transcribing the next chunks', async () => {
    let call = 0
    const { pipeline, segments, errors } = createPipeline(async () => {
      if (call++ === 0) throw new Error('rate limited')
      return { text: 'still here', engine: 'groq' }
    })
    pipeline.push(chunk('me', 0))
    pipeline.push(chunk('me', 5_000))
    await pipeline.drain()
    expect([segments.map((segment) => segment.text), errors.length]).toEqual([['still here'], 1])
  })
})

describe('dropping invented text', () => {
  it('drops a chunk transcribed as a phrase Whisper invents on silence', async () => {
    const { pipeline, segments } = createPipeline(async () => ({ text: 'E aí', engine: 'groq' }))
    pipeline.push(chunk('others', 0))
    await pipeline.drain()
    expect(segments).toEqual([])
  })
})

describe('dropping the microphone echo', () => {
  function echoPipeline(texts: string[]) {
    let call = 0
    const created = createPipeline(async () => ({ text: texts[call++] ?? '', engine: 'groq' }))
    created.pipeline.setSystemAudio(true)
    return created
  }

  it('drops a microphone segment that repeats the system sound', async () => {
    const { pipeline, segments } = echoPipeline(['precisa mandar a pauta antes da reunião', 'precisa mandar a pauta antes da reunião', 'próximo assunto'])
    pipeline.push(chunk('others', 0))
    pipeline.push(chunk('me', 0))
    pipeline.push(chunk('others', 3_000))
    await pipeline.drain()
    expect(segments.map((segment) => segment.speaker)).toEqual(['others', 'others'])
  })

  it('holds a microphone segment until the system sound after it is transcribed', async () => {
    const { pipeline, segments } = echoPipeline(['vamos fechar o pedido', 'combinado então'])
    pipeline.push(chunk('me', 0))
    pipeline.push(chunk('others', 3_000))
    await pipeline.drain()
    expect(segments.map((segment) => segment.text)).toEqual(['vamos fechar o pedido', 'combinado então'])
  })

  it('hands out held segments when the recording stops', async () => {
    const { pipeline, segments } = echoPipeline(['vamos fechar o pedido'])
    pipeline.push(chunk('me', 0))
    await pipeline.drain()
    expect(segments.map((segment) => segment.text)).toEqual(['vamos fechar o pedido'])
  })
})

describe('not holding forever', () => {
  it('hands out a microphone segment when the system sound stops arriving', async () => {
    let call = 0
    const texts = ['primeira fala', 'segunda fala']
    const { pipeline, segments } = createPipeline(async () => ({ text: texts[call++] ?? '', engine: 'groq' }))
    pipeline.setSystemAudio(true)
    pipeline.push(chunk('me', 0))
    pipeline.push(chunk('me', 25_000))
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(segments.map((segment) => segment.text)).toEqual(['primeira fala'])
  })
})
