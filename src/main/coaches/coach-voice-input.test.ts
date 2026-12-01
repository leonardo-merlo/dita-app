import { describe, expect, it } from 'vitest'
import { encodeWav } from '@shared/wav'
import type { AudioRecorder, RecordedAudio } from '../dictation/dictation-controller'
import { MissingApiKeyError, type Transcriber } from '../transcription/transcriber'
import {
  ALREADY_RECORDING_MESSAGE,
  CoachVoiceInput,
  DICTATION_BUSY_MESSAGE,
  NO_SPEECH_MESSAGE,
  NOT_RECORDING_MESSAGE,
  VOICE_NO_API_KEY_MESSAGE
} from './coach-voice-input'

const RATE = 16_000

function tone(seconds: number, amplitude = 0.5): RecordedAudio {
  const samples = new Float32Array(RATE * seconds)
  for (let index = 0; index < samples.length; index++) samples[index] = amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
  return { wav: Buffer.from(encodeWav(samples, RATE)), durationMs: seconds * 1_000 }
}

interface Setup {
  voice: CoachVoiceInput
  calls: string[]
}

function setup(options: { audio?: RecordedAudio; transcribe?: Transcriber['transcribe']; dictating?: boolean; startError?: Error } = {}): Setup {
  const calls: string[] = []
  const recorder: AudioRecorder = {
    start: async (deviceId) => {
      calls.push(`start:${deviceId}`)
      if (options.startError) throw options.startError
    },
    stop: async () => {
      calls.push('stop')
      return options.audio ?? tone(2)
    }
  }
  const transcriber: Transcriber = {
    transcribe:
      options.transcribe ??
      (async (_wav, transcribeOptions) => {
        calls.push(`transcribe:${transcribeOptions.language}`)
        return { text: '  Como começo uma apresentação?  ', engine: 'groq' }
      })
  }
  const voice = new CoachVoiceInput({
    recorder,
    transcriber,
    isDictating: () => options.dictating === true,
    getSettings: () => ({ microphoneId: 'mic-1', language: 'pt' })
  })
  return { voice, calls }
}

describe('recording a chat message', () => {
  it('returns the trimmed transcript', async () => {
    const { voice } = setup()
    await voice.start()
    await expect(voice.stop()).resolves.toBe('Como começo uma apresentação?')
  })

  it('uses the chosen microphone and the dictation language', async () => {
    const { voice, calls } = setup()
    await voice.start()
    await voice.stop()
    expect(calls).toEqual(['start:mic-1', 'stop', 'transcribe:pt'])
  })

  it('is busy while recording and free after the transcript', async () => {
    const { voice } = setup()
    await voice.start()
    expect(voice.busy).toBe(true)
    await voice.stop()
    expect(voice.busy).toBe(false)
  })
})

describe('refusing to record', () => {
  it('throws while a dictation is in progress', async () => {
    const { voice, calls } = setup({ dictating: true })
    await expect(voice.start()).rejects.toThrow(DICTATION_BUSY_MESSAGE)
    expect(calls).toEqual([])
  })

  it('throws when already recording', async () => {
    const { voice } = setup()
    await voice.start()
    await expect(voice.start()).rejects.toThrow(ALREADY_RECORDING_MESSAGE)
  })

  it('throws when stopping without recording', async () => {
    await expect(setup().voice.stop()).rejects.toThrow(NOT_RECORDING_MESSAGE)
  })

  it('reports a microphone error and stays free', async () => {
    const { voice } = setup({ startError: new Error('denied') })
    await expect(voice.start()).rejects.toThrow('Microphone unavailable: denied')
    expect(voice.busy).toBe(false)
  })
})

describe('failing a transcript', () => {
  it('reports silence without calling the transcriber', async () => {
    const { voice, calls } = setup({ audio: tone(2, 0) })
    await voice.start()
    await expect(voice.stop()).rejects.toThrow(NO_SPEECH_MESSAGE)
    expect(calls).not.toContain('transcribe:pt')
  })

  it('reports an empty transcript as no speech', async () => {
    const { voice } = setup({ transcribe: async () => ({ text: ' ', engine: 'groq' }) })
    await voice.start()
    await expect(voice.stop()).rejects.toThrow(NO_SPEECH_MESSAGE)
  })

  it('asks for the API key when it is missing', async () => {
    const { voice } = setup({
      transcribe: async () => {
        throw new MissingApiKeyError()
      }
    })
    await voice.start()
    await expect(voice.stop()).rejects.toThrow(VOICE_NO_API_KEY_MESSAGE)
  })

  it('is free again after a failure', async () => {
    const { voice } = setup({ audio: tone(2, 0) })
    await voice.start()
    await voice.stop().catch(() => undefined)
    expect(voice.busy).toBe(false)
  })
})

describe('cancelling a recording', () => {
  it('stops the recorder without transcribing', async () => {
    const { voice, calls } = setup()
    await voice.start()
    await voice.cancel()
    expect(calls).toEqual(['start:mic-1', 'stop'])
  })

  it('does nothing when not recording', async () => {
    const { voice, calls } = setup()
    await voice.cancel()
    expect(calls).toEqual([])
  })
})
