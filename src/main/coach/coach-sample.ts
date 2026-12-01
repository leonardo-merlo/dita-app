import { countKeySequence, splitSentences, tokenizeWords } from '../insights/tokenize'

export const SAMPLE_SIZE = 40
export const TARGETED_SIZE = 20
export const MIN_SENTENCE_WORDS = 4
export const MAX_SENTENCE_WORDS = 60
export const MIN_REVIEW_WORDS = 300
export const MIN_CANDIDATES = 10

const DATA_TAG = /<\s*\/?\s*(patterns|sentences|previous)\b[^>]*>/gi

export interface Candidate {
  text: string
  keys: string[]
}

export function sentenceCandidates(rawTexts: string[]): Candidate[] {
  const seen = new Set<string>()
  const candidates: Candidate[] = []
  for (const text of rawTexts) {
    for (const piece of splitSentences(text)) {
      const cleaned = piece.replace(DATA_TAG, ' ').replace(/\s+/g, ' ').trim()
      const keys = tokenizeWords(cleaned).map((token) => token.key)
      if (keys.length < MIN_SENTENCE_WORDS || keys.length > MAX_SENTENCE_WORDS) continue
      const id = keys.join(' ')
      if (seen.has(id)) continue
      seen.add(id)
      candidates.push({ text: cleaned, keys })
    }
  }
  return candidates
}

export function hasEnoughData(rawWords: number, candidateCount: number): boolean {
  return rawWords >= MIN_REVIEW_WORDS && candidateCount >= MIN_CANDIDATES
}

function shuffled(values: number[], random: () => number): number[] {
  const result = [...values]
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1))
    const current = result[index] as number
    result[index] = result[other] as number
    result[other] = current
  }
  return result
}

export function buildSample(candidates: Candidate[], targets: string[][], random: () => number): string[] {
  const used = new Set<number>()
  const picked: number[] = []
  const take = (index: number): void => {
    used.add(index)
    picked.push(index)
  }
  const matches = targets
    .filter((target) => target.length > 0)
    .map((target) => candidates.flatMap((candidate, index) => (countKeySequence(candidate.keys, target) > 0 ? [index] : [])))
  const pointers = matches.map(() => 0)
  let progress = true
  while (progress && picked.length < TARGETED_SIZE) {
    progress = false
    matches.forEach((list, target) => {
      if (picked.length >= TARGETED_SIZE) return
      let pointer = pointers[target] ?? 0
      while (pointer < list.length && used.has(list[pointer] as number)) pointer++
      pointers[target] = pointer
      const next = list[pointer]
      if (next === undefined) return
      take(next)
      progress = true
    })
  }
  const rest = shuffled(
    candidates.map((_, index) => index).filter((index) => !used.has(index)),
    random
  )
  for (const index of rest) {
    if (picked.length >= SAMPLE_SIZE) break
    take(index)
  }
  return picked.map((index) => candidates[index]?.text ?? '')
}
