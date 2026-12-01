import type { FillerWordStat, PhraseStat, SpeechPatterns, WordStat } from '@shared/types'
import { STOPWORDS } from './stopwords'
import { tokenizeSentences, tokenizeWords, type Token } from './tokenize'

export interface TextRow {
  rawText: string
  finalText: string
}

interface FillerCounts {
  words: number
  counts: number[]
}

const PHRASE_MIN_WORDS = 3
const PHRASE_MAX_WORDS = 5
const PHRASE_MIN_COUNT = 3
const PHRASE_LIMIT = 10
const TOP_WORDS_LIMIT = 15
const REMOVED_WORDS_LIMIT = 10
const LONG_SENTENCE_WORDS = 30
const SENTENCE_PUNCTUATION = /[.!?]/
const DIGITS_ONLY = /^\p{N}+$/u

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

class FormCounter {
  private readonly counts = new Map<string, number>()
  private readonly forms = new Map<string, Map<string, number>>()

  add(key: string, form: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1)
    const forms = this.forms.get(key) ?? new Map<string, number>()
    forms.set(form, (forms.get(form) ?? 0) + 1)
    this.forms.set(key, forms)
  }

  formOf(key: string): string {
    let best = key
    let bestCount = 0
    for (const [form, count] of this.forms.get(key) ?? []) {
      if (count > bestCount) {
        best = form
        bestCount = count
      }
    }
    return best
  }

  top(limit: number): WordStat[] {
    return [...this.counts]
      .map(([key, count]) => ({ word: this.formOf(key), count }))
      .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word))
      .slice(0, limit)
  }
}

function rawWordsOf(rows: TextRow[]): Token[][] {
  return rows.map((row) => tokenizeWords(row.rawText))
}

function fillerKeysOf(fillerWords: string[]): string[][] {
  return fillerWords.map((word) => tokenizeWords(word).map((token) => token.key))
}

function startsSequence(tokens: Token[], start: number, keys: string[]): boolean {
  for (let offset = 0; offset < keys.length; offset++) {
    if (tokens[start + offset]?.key !== keys[offset]) return false
  }
  return true
}

function countFillers(rowWords: Token[][], fillers: string[][]): FillerCounts {
  const counts = fillers.map(() => 0)
  const byFirstKey = new Map<string, number[]>()
  fillers.forEach((keys, index) => {
    const first = keys[0]
    if (first === undefined) return
    byFirstKey.set(first, [...(byFirstKey.get(first) ?? []), index])
  })
  let words = 0
  for (const tokens of rowWords) {
    words += tokens.length
    tokens.forEach((token, start) => {
      for (const index of byFirstKey.get(token.key) ?? []) {
        if (startsSequence(tokens, start, fillers[index] ?? [])) counts[index] = (counts[index] ?? 0) + 1
      }
    })
  }
  return { words, counts }
}

function per100(count: number, words: number): number {
  return words === 0 ? 0 : (count * 100) / words
}

function fillerStats(fillerWords: string[], now: FillerCounts, before: FillerCounts | null): FillerWordStat[] {
  return fillerWords
    .map((word, index) => {
      const count = now.counts[index] ?? 0
      const rate = per100(count, now.words)
      const previousRate = before === null ? null : per100(before.counts[index] ?? 0, before.words)
      const stat: FillerWordStat = {
        word,
        count,
        per100: round(rate, 2),
        previousPer100: previousRate === null ? null : round(previousRate, 2),
        changePercent: previousRate === null || previousRate === 0 ? null : Math.round(((rate - previousRate) / previousRate) * 100)
      }
      return { stat, index }
    })
    .sort((a, b) => b.stat.count - a.stat.count || a.index - b.index)
    .map(({ stat }) => stat)
}

export function computeFillers(current: TextRow[], previous: TextRow[] | null, fillerWords: string[]): FillerWordStat[] {
  const fillers = fillerKeysOf(fillerWords)
  const before = previous === null ? null : countFillers(rawWordsOf(previous), fillers)
  return fillerStats(fillerWords, countFillers(rawWordsOf(current), fillers), before)
}

interface WindowLevel {
  prefixes: number[]
  lastWords: number[]
  counts: number[]
}

function phraseCandidates(sentences: Token[][]): Array<{ key: string; size: number; count: number }> {
  const wordIds = new Map<string, number>()
  const wordKeys: string[] = []
  const total = sentences.reduce((sum, tokens) => sum + tokens.length, 0)
  const words = new Int32Array(total)
  const sentenceEnds = new Int32Array(total)
  let position = 0
  for (const tokens of sentences) {
    const end = position + tokens.length
    for (const token of tokens) {
      let id = wordIds.get(token.key)
      if (id === undefined) {
        id = wordKeys.length
        wordIds.set(token.key, id)
        wordKeys.push(token.key)
      }
      words[position] = id
      sentenceEnds[position] = end
      position += 1
    }
  }
  // Words and windows are numbered instead of joined into strings: windows[p] is the id of the
  // window of the current size starting at p (-1 when it does not fit or its prefix was too rare),
  // and each size's ids are built from the previous size's ids plus the next word.
  let windows = Int32Array.from(words)
  const levels: WindowLevel[] = []
  for (let size = 2; size <= PHRASE_MAX_WORDS; size++) {
    const shorter = size > PHRASE_MIN_WORDS ? levels[levels.length - 1] : undefined
    const level: WindowLevel = { prefixes: [], lastWords: [], counts: [] }
    const ids = new Map<number, number>()
    const next = new Int32Array(total).fill(-1)
    for (let start = 0; start + size <= total; start++) {
      const prefix = windows[start] ?? -1
      const lastWord = words[start + size - 1] ?? -1
      if (prefix < 0 || start + size > (sentenceEnds[start] ?? 0)) continue
      if (shorter !== undefined && (shorter.counts[prefix] ?? 0) < PHRASE_MIN_COUNT) continue
      const pair = prefix * wordKeys.length + lastWord
      let id = ids.get(pair)
      if (id === undefined) {
        id = level.counts.length
        ids.set(pair, id)
        level.prefixes.push(prefix)
        level.lastWords.push(lastWord)
        level.counts.push(0)
      }
      level.counts[id] = (level.counts[id] ?? 0) + 1
      next[start] = id
    }
    levels.push(level)
    windows = next
  }
  const keyOf = (levelIndex: number, id: number): string => {
    const level = levels[levelIndex]
    if (level === undefined) return wordKeys[id] ?? ''
    return `${keyOf(levelIndex - 1, level.prefixes[id] ?? 0)} ${wordKeys[level.lastWords[id] ?? 0] ?? ''}`
  }
  const candidates: Array<{ key: string; size: number; count: number }> = []
  levels.forEach((level, levelIndex) => {
    const size = levelIndex + 2
    if (size < PHRASE_MIN_WORDS) return
    level.counts.forEach((count, id) => {
      if (count < PHRASE_MIN_COUNT) return
      const key = keyOf(levelIndex, id)
      const meaningful = key.split(' ').filter((word) => !STOPWORDS.has(word)).length
      if (meaningful >= 2) candidates.push({ key, size, count })
    })
  })
  return candidates
}

function phrasesOf(sentences: Token[][]): PhraseStat[] {
  const candidates = phraseCandidates(sentences)
  const absorbed = new Set<string>()
  for (const candidate of candidates) {
    const words = candidate.key.split(' ')
    for (let size = PHRASE_MIN_WORDS; size < words.length; size++) {
      for (let start = 0; start + size <= words.length; start++) absorbed.add(`${words.slice(start, start + size).join(' ')}|${candidate.count}`)
    }
  }
  const top = candidates
    .filter((candidate) => !absorbed.has(`${candidate.key}|${candidate.count}`))
    .sort((a, b) => b.count - a.count || b.size - a.size || a.key.localeCompare(b.key))
    .slice(0, PHRASE_LIMIT)
  const wanted = new Set(top.map((candidate) => candidate.key))
  const wantedFirstKeys = new Set(top.map((candidate) => candidate.key.split(' ')[0] ?? ''))
  const wantedSizes = [...new Set(top.map((candidate) => candidate.size))]
  const forms = new FormCounter()
  for (const tokens of sentences) {
    tokens.forEach((token, start) => {
      if (!wantedFirstKeys.has(token.key)) return
      for (const size of wantedSizes) {
        if (start + size > tokens.length) continue
        const window = tokens.slice(start, start + size)
        const key = window.map((part) => part.key).join(' ')
        if (wanted.has(key)) forms.add(key, window.map((part) => part.text).join(' '))
      }
    })
  }
  return top.map((candidate) => ({ phrase: forms.formOf(candidate.key), count: candidate.count }))
}

export function computePhrases(rows: TextRow[]): PhraseStat[] {
  return phrasesOf(rows.flatMap((row) => tokenizeSentences(row.rawText)))
}

function topWordsOf(rowWords: Token[][], fillerWords: string[]): WordStat[] {
  const fillerKeys = new Set(
    fillerKeysOf(fillerWords)
      .filter((keys) => keys.length === 1)
      .map((keys) => keys[0] ?? '')
  )
  const counter = new FormCounter()
  for (const tokens of rowWords) {
    for (const token of tokens) {
      if (token.key.length < 2 || DIGITS_ONLY.test(token.key) || STOPWORDS.has(token.key) || fillerKeys.has(token.key)) continue
      counter.add(token.key, token.text)
    }
  }
  return counter.top(TOP_WORDS_LIMIT)
}

export function computeTopWords(rows: TextRow[], fillerWords: string[]): WordStat[] {
  return topWordsOf(rawWordsOf(rows), fillerWords)
}

function cleanupOf(rawWords: Token[][], finalWords: Token[][]): SpeechPatterns['cleanup'] {
  let rawCount = 0
  let removed = 0
  const counter = new FormCounter()
  rawWords.forEach((raw, index) => {
    const final = finalWords[index] ?? []
    rawCount += raw.length
    removed += Math.max(0, raw.length - final.length)
    const remaining = new Map<string, number>()
    for (const token of final) remaining.set(token.key, (remaining.get(token.key) ?? 0) + 1)
    for (const token of raw) {
      const left = remaining.get(token.key) ?? 0
      if (left > 0) remaining.set(token.key, left - 1)
      else counter.add(token.key, token.text)
    }
  })
  return {
    removedPercent: rawCount === 0 ? null : round((removed * 100) / rawCount, 1),
    removedWords: counter.top(REMOVED_WORDS_LIMIT)
  }
}

export function computeCleanup(rows: TextRow[]): SpeechPatterns['cleanup'] {
  return cleanupOf(
    rawWordsOf(rows),
    rows.map((row) => tokenizeWords(row.finalText))
  )
}

function sentencesOf(punctuatedRows: Token[][][]): SpeechPatterns['sentences'] {
  const lengths = punctuatedRows.flatMap((sentences) => sentences.map((tokens) => tokens.length))
  if (lengths.length === 0) return null
  const total = lengths.reduce((sum, length) => sum + length, 0)
  const long = lengths.filter((length) => length > LONG_SENTENCE_WORDS).length
  return { averageWords: round(total / lengths.length, 1), longPercent: round((long * 100) / lengths.length, 1) }
}

export function computeSentences(rows: TextRow[]): SpeechPatterns['sentences'] {
  return sentencesOf(rows.filter((row) => SENTENCE_PUNCTUATION.test(row.rawText)).map((row) => tokenizeSentences(row.rawText)))
}

export function computeSpeechPatterns(current: TextRow[], previous: TextRow[] | null, fillerWords: string[]): SpeechPatterns {
  const sentences = current.map((row) => tokenizeSentences(row.rawText))
  // Sentence breaks never fall inside a word, so the flattened sentences are the row's raw words.
  const rawWords = sentences.map((rowSentences) => rowSentences.flat())
  const fillers = fillerKeysOf(fillerWords)
  const before = previous === null ? null : countFillers(rawWordsOf(previous), fillers)
  return {
    rawWords: rawWords.reduce((sum, tokens) => sum + tokens.length, 0),
    fillers: fillerStats(fillerWords, countFillers(rawWords, fillers), before),
    phrases: phrasesOf(sentences.flat()),
    topWords: topWordsOf(rawWords, fillerWords),
    cleanup: cleanupOf(
      rawWords,
      current.map((row) => tokenizeWords(row.finalText))
    ),
    sentences: sentencesOf(current.flatMap((row, index) => (SENTENCE_PUNCTUATION.test(row.rawText) ? [sentences[index] ?? []] : [])))
  }
}
