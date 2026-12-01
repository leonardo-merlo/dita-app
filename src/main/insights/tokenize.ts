import { foldText } from '@shared/normalize'

export interface Token {
  text: string
  key: string
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu
const SENTENCE_BREAK = /[.!?…]+(?=\s|$)|\n+/u
const KEY_CACHE_LIMIT = 50_000

const keyCache = new Map<string, string>()

function keyOf(word: string): string {
  const cached = keyCache.get(word)
  if (cached !== undefined) return cached
  const key = foldText(word)
  // Dropping the whole cache when it fills keeps memory bounded without tracking recency.
  if (keyCache.size >= KEY_CACHE_LIMIT) keyCache.clear()
  keyCache.set(word, key)
  return key
}

export function tokenizeWords(text: string): Token[] {
  return Array.from(text.normalize('NFC').matchAll(WORD), (match) => {
    const word = match[0].toLowerCase()
    return { text: word, key: keyOf(word) }
  })
}

export function splitSentences(text: string): string[] {
  return text.split(SENTENCE_BREAK)
}

export function tokenizeSentences(text: string): Token[][] {
  return splitSentences(text)
    .map(tokenizeWords)
    .filter((tokens) => tokens.length > 0)
}

export function countKeySequence(keys: string[], target: string[]): number {
  if (target.length === 0) return 0
  let count = 0
  for (let start = 0; start + target.length <= keys.length; start++) {
    if (target.every((key, offset) => keys[start + offset] === key)) count++
  }
  return count
}
