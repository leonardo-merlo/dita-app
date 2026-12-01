import type { VoiceMetrics } from '@shared/types'

const HEADER_BYTES = 44
const FRAME_MS = 50
const FLOOR_DB = -50
const RELATIVE_DB = 30
const MIN_PAUSE_MS = 600
const MIN_VOICED_FRAMES = 10

export const EMPTY_VOICE: VoiceMetrics = {
  wordsPerMinute: null,
  pauseCount: null,
  longestPauseMs: null,
  silencePercent: null,
  volumeVariationDb: null
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function frameLevels(wav: Buffer): number[] {
  if (wav.length < HEADER_BYTES) return []
  const sampleRate = wav.readUInt32LE(24)
  const frameSize = Math.round((sampleRate * FRAME_MS) / 1000)
  if (frameSize <= 0) return []
  const sampleCount = Math.floor((wav.length - HEADER_BYTES) / 2)
  const levels: number[] = []
  for (let start = 0; start + frameSize <= sampleCount; start += frameSize) {
    let sum = 0
    for (let index = start; index < start + frameSize; index++) {
      const sample = wav.readInt16LE(HEADER_BYTES + index * 2) / 32768
      sum += sample * sample
    }
    const rms = Math.sqrt(sum / frameSize)
    levels.push(rms === 0 ? Number.NEGATIVE_INFINITY : 20 * Math.log10(rms))
  }
  return levels
}

function standardDeviation(values: number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length)
}

export function measureVoice(wav: Buffer, words: number): VoiceMetrics {
  const levels = frameLevels(wav)
  const finite = levels.filter(Number.isFinite).sort((a, b) => a - b)
  if (finite.length === 0) return EMPTY_VOICE
  const percentile95 = finite[Math.floor(0.95 * (finite.length - 1))] ?? FLOOR_DB
  const threshold = Math.max(FLOOR_DB, percentile95 - RELATIVE_DB)
  const voiced = levels.map((level) => level > threshold)
  const voicedLevels = levels.filter((_, index) => voiced[index] === true)
  if (voicedLevels.length < MIN_VOICED_FRAMES) return EMPTY_VOICE
  const first = voiced.indexOf(true)
  const last = voiced.lastIndexOf(true)
  const spanMs = (last - first + 1) * FRAME_MS
  const pauses: number[] = []
  let silentFrames = 0
  for (let index = first; index <= last; index++) {
    if (voiced[index] === true) {
      if (silentFrames * FRAME_MS >= MIN_PAUSE_MS) pauses.push(silentFrames * FRAME_MS)
      silentFrames = 0
    } else {
      silentFrames++
    }
  }
  const pauseMs = pauses.reduce((sum, pause) => sum + pause, 0)
  return {
    wordsPerMinute: Math.round(words / (spanMs / 60_000)),
    pauseCount: pauses.length,
    longestPauseMs: pauses.length === 0 ? 0 : Math.max(...pauses),
    silencePercent: round1((pauseMs * 100) / spanMs),
    volumeVariationDb: round1(standardDeviation(voicedLevels))
  }
}
