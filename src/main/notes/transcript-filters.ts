import { foldText } from '@shared/normalize'

// Whisper answers near-silence and background noise with phrases it saw at the end of videos. A segment made
// only of these (once or repeated) is dropped; the same words inside a longer sentence are kept.
const SILENCE_PHRASES = new Set([
  'e ai',
  'obrigado',
  'obrigada',
  'muito obrigado',
  'muito obrigada',
  'obrigado por assistir',
  'obrigada por assistir',
  'tchau',
  'ate a proxima',
  'inscreva se no canal',
  'legendas pela comunidade amara org',
  'thank you',
  'thanks',
  'thanks for watching',
  'thank you for watching',
  'bye',
  'you',
  'gracias'
])

function words(text: string): string[] {
  return foldText(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .split(' ')
    .filter((word) => word.length > 0)
}

/** True when the text has no words at all ("...") or is only a phrase Whisper invents on silence. */
export function isSilenceHallucination(text: string): boolean {
  const sentences = foldText(text)
    .split(/[.!?…,]+(?=\s|$)/)
    .map((sentence) => words(sentence).join(' '))
    .filter((sentence) => sentence.length > 0)
  return sentences.every((sentence) => SILENCE_PHRASES.has(sentence))
}

export interface TimedText {
  startedMs: number
  endMs: number
  text: string
}

// The microphone and the system sound are cut into chunks at different moments, so the system segments around the
// microphone segment are compared, with this much margin on each side.
export const ECHO_WINDOW_MS = 2_000
// A segment counts as an echo when most of its words, and many of its word pairs, were also in the system sound.
const ECHO_WORD_RATIO = 0.6
const ECHO_PAIR_RATIO = 0.35

function pairs(list: string[]): string[] {
  return list.slice(1).map((word, index) => `${list[index]} ${word}`)
}

function shareOf(items: string[], pool: Set<string>): number {
  return items.filter((item) => pool.has(item)).length / items.length
}

/**
 * True when a microphone segment repeats what the system sound said at the same time, which is what happens when
 * the speakers are loud enough for the microphone to pick them up.
 */
export function isEchoOfOthers(mine: TimedText, others: TimedText[]): boolean {
  const mineWords = words(mine.text)
  if (mineWords.length === 0) return false
  const nearby = others.filter((segment) => segment.endMs >= mine.startedMs - ECHO_WINDOW_MS && segment.startedMs <= mine.endMs + ECHO_WINDOW_MS)
  if (nearby.length === 0) return false
  const othersWords = nearby.map((segment) => words(segment.text))
  if (shareOf(mineWords, new Set(othersWords.flat())) < ECHO_WORD_RATIO) return false
  if (mineWords.length < 3) return true
  return shareOf(pairs(mineWords), new Set(othersWords.flatMap(pairs))) >= ECHO_PAIR_RATIO
}
