import { describe, expect, it } from 'vitest'
import { encodeWav } from '@shared/wav'
import { isDictionaryEcho, isLikelyHintEcho, isSilent, measureWav, startsWithHint, trimTrailingSilence } from './audio-level'

const RATE = 16_000

function tone(amplitude: number, seconds = 1, voicedSeconds = seconds): Buffer {
  const samples = new Float32Array(RATE * seconds)
  for (let index = 0; index < RATE * voicedSeconds; index++) samples[index] = amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
  return Buffer.from(encodeWav(samples, RATE))
}

const entries = [
  { phrase: 'Gravatá', replacement: null },
  { phrase: 'fullstack', replacement: 'FullStack' },
  { phrase: 'supabase', replacement: 'Supabase' }
]

describe('audio level', () => {
  it('returns null for a buffer that is not a WAV', () => {
    expect(measureWav(Buffer.from('fake-wav'))).toBeNull()
  })

  it('measures the peak of a tone', () => {
    expect(measureWav(tone(0.5))?.peak).toBeCloseTo(0.5, 2)
  })

  it('treats near-zero audio as silent', () => {
    expect(isSilent(measureWav(tone(0.005)))).toBe(true)
  })

  it('does not treat speech-level audio as silent', () => {
    expect(isSilent(measureWav(tone(0.3)))).toBe(false)
  })

  it('measures how long the audio has voice', () => {
    expect(measureWav(tone(0.3, 2, 0.5))?.voicedMs).toBe(500)
  })

  it('treats a recording with a click and no speech as silent', () => {
    expect(isSilent(measureWav(tone(0.1, 3, 0.1)))).toBe(true)
  })

  it('does not treat an unreadable buffer as silent', () => {
    expect(isSilent(null)).toBe(false)
  })
})

describe('dictionary echo', () => {
  it('flags a transcript made only of dictionary words', () => {
    expect(isDictionaryEcho('Gravatá, FullStack.', entries)).toBe(true)
  })

  it('accepts a sentence with ordinary words', () => {
    expect(isDictionaryEcho('Estou usando Supabase hoje', entries)).toBe(false)
  })

  it('ignores an empty transcript', () => {
    expect(isDictionaryEcho('  ', entries)).toBe(false)
  })

  it('discards an echo only when the audio was quiet', () => {
    expect(isLikelyHintEcho('Supabase', entries, measureWav(tone(0.008)))).toBe(true)
  })

  it('recognises a transcript that repeats the start of the hint', () => {
    expect(startsWithHint('Gravata, FullStack, Pt.', 'Gravataí, FullStack, Wesley, Claude')).toBe(true)
  })

  it('recognises the echo when the hint opens with a symbol-only term', () => {
    expect(startsWithHint('Groq, Gravata, FullStack, Pt.', '-, Groq, Gravataí, FullStack, Wesley')).toBe(true)
  })

  it('does not take a normal sentence for the hint', () => {
    expect(startsWithHint('Gravataí é uma cidade', 'Gravataí, FullStack, Wesley')).toBe(false)
  })

  it('discards a quiet hint echo with words outside the dictionary', () => {
    expect(isLikelyHintEcho('Gravata, FullStack, Wes, Ss.', entries, measureWav(tone(0.008)), 'Gravataí, FullStack, Wesley')).toBe(true)
  })

  it('keeps a single dictionary word said out loud', () => {
    expect(isLikelyHintEcho('Supabase', entries, measureWav(tone(0.4)))).toBe(false)
  })
})

function speechThenTail(speechSeconds: number, speechAmplitude: number, tailSeconds: number, tailAmplitude: number): Buffer {
  const samples = new Float32Array(RATE * (speechSeconds + tailSeconds))
  for (let index = 0; index < samples.length; index++) {
    const amplitude = index < RATE * speechSeconds ? speechAmplitude : tailAmplitude
    samples[index] = amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
  }
  return Buffer.from(encodeWav(samples, RATE))
}

function seconds(wav: Buffer): number {
  return wav.readUInt32LE(40) / 2 / RATE
}

describe('trimming trailing silence', () => {
  it('cuts a long quiet tail, keeping one second after the last speech', () => {
    expect(seconds(trimTrailingSilence(speechThenTail(5, 0.3, 20, 0.002)))).toBeCloseTo(6, 1)
  })

  it('cuts background noise that is loud but far below the speech', () => {
    expect(seconds(trimTrailingSilence(speechThenTail(5, 0.3, 20, 0.03)))).toBeCloseTo(6, 1)
  })

  it('keeps a soft speaker whose whole dictation is quiet', () => {
    expect(seconds(trimTrailingSilence(speechThenTail(5, 0.03, 0, 0)))).toBeCloseTo(5, 1)
  })

  it('returns the same buffer when there is nothing to cut', () => {
    const wav = speechThenTail(5, 0.3, 0.5, 0.002)
    expect(trimTrailingSilence(wav)).toBe(wav)
  })

  it('returns the same buffer when no speech is found', () => {
    const wav = speechThenTail(0, 0, 3, 0.002)
    expect(trimTrailingSilence(wav)).toBe(wav)
  })

  it('returns a buffer that is not a WAV unchanged', () => {
    const fake = Buffer.from('fake-wav')
    expect(trimTrailingSilence(fake)).toBe(fake)
  })

  it('writes a header that matches the shorter audio', () => {
    const trimmed = trimTrailingSilence(speechThenTail(5, 0.3, 20, 0.002))
    expect(trimmed.readUInt32LE(4)).toBe(trimmed.length - 8)
  })
})
