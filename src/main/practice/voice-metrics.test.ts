import { describe, expect, it } from 'vitest'
import { encodeWav } from '@shared/wav'
import { EMPTY_VOICE, measureVoice } from './voice-metrics'

const RATE = 16_000

interface Part {
  ms: number
  amplitude: number
}

function tone(ms: number, amplitude = 0.5): Part {
  return { ms, amplitude }
}

function silence(ms: number): Part {
  return { ms, amplitude: 0 }
}

function wavOf(parts: Part[]): Buffer {
  const total = parts.reduce((sum, part) => sum + (part.ms * RATE) / 1000, 0)
  const samples = new Float32Array(total)
  let offset = 0
  for (const part of parts) {
    const count = (part.ms * RATE) / 1000
    for (let index = 0; index < count; index++) samples[offset + index] = part.amplitude * Math.sin((2 * Math.PI * 220 * index) / RATE)
    offset += count
  }
  return Buffer.from(encodeWav(samples, RATE))
}

describe('measuring a voice that cannot be measured', () => {
  it('returns empty metrics for silence', () => {
    expect(measureVoice(wavOf([silence(3000)]), 0)).toEqual(EMPTY_VOICE)
  })

  it('returns empty metrics when too little is voiced', () => {
    expect(measureVoice(wavOf([tone(400)]), 2)).toEqual(EMPTY_VOICE)
  })

  it('returns empty metrics for a buffer without audio data', () => {
    expect(measureVoice(Buffer.alloc(10), 0)).toEqual(EMPTY_VOICE)
  })
})

describe('measuring pauses', () => {
  it('counts a pause and its length', () => {
    expect(measureVoice(wavOf([tone(2000), silence(1000), tone(2000)]), 10)).toMatchObject({ pauseCount: 1, longestPauseMs: 1000, silencePercent: 20 })
  })

  it('reports the longest of several pauses', () => {
    expect(measureVoice(wavOf([tone(1000), silence(700), tone(1000), silence(1200), tone(1000)]), 10)).toMatchObject({ pauseCount: 2, longestPauseMs: 1200 })
  })

  it('does not count a short gap as a pause', () => {
    expect(measureVoice(wavOf([tone(2000), silence(300), tone(2000)]), 10)).toMatchObject({ pauseCount: 0, longestPauseMs: 0 })
  })
})

describe('measuring pace', () => {
  it('divides the words by the speaking span', () => {
    expect(measureVoice(wavOf([tone(2000), silence(1000), tone(2000)]), 10).wordsPerMinute).toBe(120)
  })

  it('ignores the silence before and after speaking', () => {
    expect(measureVoice(wavOf([silence(1000), tone(3000), silence(1000)]), 6)).toMatchObject({ wordsPerMinute: 120, pauseCount: 0 })
  })
})

describe('measuring volume variation', () => {
  it('reports no variation for a steady voice', () => {
    expect(measureVoice(wavOf([tone(3000)]), 6).volumeVariationDb).toBe(0)
  })

  it('reports the spread between a loud and a quiet part', () => {
    expect(measureVoice(wavOf([tone(2000, 0.5), tone(2000, 0.05)]), 8).volumeVariationDb).toBe(10)
  })
})
