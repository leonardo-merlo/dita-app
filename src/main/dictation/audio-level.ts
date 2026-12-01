import { normalizeKey } from '../personalization/normalize'
import type { DictionaryEntry } from '@shared/types'

const HEADER_BYTES = 44
const BYTES_PER_SAMPLE = 2

// Below this peak nothing was said: Whisper tends to answer silence with the vocabulary hint.
export const SILENCE_PEAK = 0.02
// Speech is measured in 20 ms windows louder than VOICE_RMS. Real dictations seen in use had at least ~0.5 s of
// such windows; recordings that came back as "Gravatá, FullStack, Pt." had 0 to 0.2 s.
export const VOICE_WINDOW_SAMPLES = 320
export const VOICE_RMS = 0.01
export const MIN_VOICED_MS = 300
// Quiet enough that a transcript made only of dictionary words is more likely an echo of the hint than speech.
export const QUIET_RMS = 0.01

export interface AudioLevel {
  peak: number
  rms: number
  voicedMs: number
}

/** Reads the level of a 16-bit mono PCM WAV, or returns null when the buffer is not one. */
export function measureWav(wav: Buffer): AudioLevel | null {
  if (wav.length <= HEADER_BYTES || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') return null
  if (wav.readUInt16LE(34) !== 16) return null
  const count = Math.floor((wav.length - HEADER_BYTES) / BYTES_PER_SAMPLE)
  if (count === 0) return null
  const sampleRate = wav.readUInt32LE(24) || 16_000
  let peak = 0
  let sum = 0
  let windowSum = 0
  let voicedWindows = 0
  for (let index = 0; index < count; index++) {
    const sample = wav.readInt16LE(HEADER_BYTES + index * BYTES_PER_SAMPLE) / 0x8000
    const magnitude = Math.abs(sample)
    if (magnitude > peak) peak = magnitude
    sum += sample * sample
    windowSum += sample * sample
    if ((index + 1) % VOICE_WINDOW_SAMPLES === 0) {
      if (Math.sqrt(windowSum / VOICE_WINDOW_SAMPLES) > VOICE_RMS) voicedWindows++
      windowSum = 0
    }
  }
  const voicedMs = Math.round((voicedWindows * VOICE_WINDOW_SAMPLES * 1000) / sampleRate)
  return { peak, rms: Math.sqrt(sum / count), voicedMs }
}

// Trailing silence is where Whisper invents text from the vocabulary hint, so it is cut before sending.
// "Speech" here is relative to the speaker: a window louder than a quarter of their typical loud window (the
// 90th percentile), which ignores room noise and breathing that a fixed threshold would count as voice.
const SPEECH_RELATIVE_LEVEL = 0.25
const SPEECH_PERCENTILE = 0.9
// Speech is sustained: at least 5 loud 20 ms windows (100 ms) within the last 25 (500 ms), so a click does not count.
const SUSTAINED_SPAN_WINDOWS = 25
const SUSTAINED_MIN_WINDOWS = 5
// Kept after the last speech so the end of a soft final word is not cut.
const TRAILING_KEEP_MS = 1_000

/** Returns the WAV without the quiet tail after the last speech, or the same buffer when there is nothing to cut. */
export function trimTrailingSilence(wav: Buffer): Buffer {
  if (wav.length <= HEADER_BYTES || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') return wav
  if (wav.readUInt16LE(34) !== 16) return wav
  const count = Math.floor((wav.length - HEADER_BYTES) / BYTES_PER_SAMPLE)
  const windowCount = Math.floor(count / VOICE_WINDOW_SAMPLES)
  if (windowCount === 0) return wav
  const sampleRate = wav.readUInt32LE(24) || 16_000

  const levels: number[] = []
  for (let window = 0; window < windowCount; window++) {
    let sum = 0
    for (let offset = 0; offset < VOICE_WINDOW_SAMPLES; offset++) {
      const sample = wav.readInt16LE(HEADER_BYTES + (window * VOICE_WINDOW_SAMPLES + offset) * BYTES_PER_SAMPLE) / 0x8000
      sum += sample * sample
    }
    levels.push(Math.sqrt(sum / VOICE_WINDOW_SAMPLES))
  }
  const sorted = [...levels].sort((a, b) => a - b)
  const typical = sorted[Math.floor(sorted.length * SPEECH_PERCENTILE)] ?? 0
  const threshold = Math.max(VOICE_RMS, typical * SPEECH_RELATIVE_LEVEL)

  let lastSpeech = -1
  let recentLoud = 0
  for (let window = 0; window < windowCount; window++) {
    if ((levels[window] ?? 0) > threshold) recentLoud++
    const leaving = window - SUSTAINED_SPAN_WINDOWS
    if (leaving >= 0 && (levels[leaving] ?? 0) > threshold) recentLoud--
    if ((levels[window] ?? 0) > threshold && recentLoud >= SUSTAINED_MIN_WINDOWS) lastSpeech = window
  }
  if (lastSpeech < 0) return wav

  const keepSamples = Math.round((TRAILING_KEEP_MS * sampleRate) / 1000)
  const endSample = (lastSpeech + 1) * VOICE_WINDOW_SAMPLES + keepSamples
  if (endSample >= count) return wav
  const dataBytes = endSample * BYTES_PER_SAMPLE
  const trimmed = Buffer.alloc(HEADER_BYTES + dataBytes)
  wav.copy(trimmed, 0, 0, HEADER_BYTES + dataBytes)
  trimmed.writeUInt32LE(36 + dataBytes, 4)
  trimmed.writeUInt32LE(dataBytes, 40)
  return trimmed
}

export function isSilent(level: AudioLevel | null): boolean {
  return level !== null && (level.peak < SILENCE_PEAK || level.voicedMs < MIN_VOICED_MS)
}

type EchoEntry = Pick<DictionaryEntry, 'phrase' | 'replacement'>

/** True when every word of the transcript belongs to a dictionary term, which is how a hint echo looks. */
export function isDictionaryEcho(text: string, entries: EchoEntry[]): boolean {
  const words = normalizeKey(text.replace(/[!?"'()]/g, ' ')).split(' ').filter((word) => word.length > 0)
  if (words.length === 0) return false
  const vocabulary = new Set<string>()
  for (const entry of entries) {
    for (const term of [entry.phrase, entry.replacement]) {
      if (term) for (const word of normalizeKey(term).split(' ')) if (word) vocabulary.add(word)
    }
  }
  return words.every((word) => vocabulary.has(word))
}

/** True when the transcript opens with the first two terms of the hint, the way Whisper repeats it on near-silence. */
export function startsWithHint(text: string, hint: string | undefined): boolean {
  if (!hint) return false
  const lead = hint
    .split(',')
    .map((term) => normalizeKey(term).split(' ').filter((word) => /[\p{L}\p{N}]/u.test(word)))
    .filter((words) => words.length > 0)
    .slice(0, 2)
    .flat()
  if (lead.length < 2) return false
  const words = normalizeKey(text.replace(/[!?"'()]/g, ' ')).split(' ').filter((word) => word.length > 0)
  return lead.every((word, index) => sharesStem(words[index] ?? '', word))
}

// Whisper drops accents and endings when it echoes ("Gravataí" comes back as "Gravata").
function sharesStem(a: string, b: string): boolean {
  return a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))
}

export function isLikelyHintEcho(text: string, entries: EchoEntry[], level: AudioLevel | null, hint?: string): boolean {
  return level !== null && level.rms < QUIET_RMS && (isDictionaryEcho(text, entries) || startsWithHint(text, hint))
}
