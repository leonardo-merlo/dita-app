import type { DictionaryEntry, Snippet } from '@shared/types'
import { foldText, normalizeKey } from './normalize'

export type RuleEntry = Pick<DictionaryEntry, 'phrase' | 'replacement'>
export type RuleSnippet = Pick<Snippet, 'trigger' | 'expansion'>

interface Rule {
  words: string[]
  lead: string
  trail: string
  output: string
  isSnippet: boolean
}

interface Match {
  start: number
  end: number
  rule: Rule
}

interface FoldedText {
  text: string
  starts: number[]
  ends: number[]
}

const SEPARATOR = '[\\s.,;:-]+'
const TRAILING_END = /[\s.!?]+$/u

const EDGE_LEAD = /^[.,;:-]+/u
const EDGE_TRAIL = /[.,;:-]+$/u

function toRule(phrase: string, output: string, isSnippet: boolean): Rule | null {
  const key = normalizeKey(phrase)
  if (key === '') return null
  const edges = foldText(phrase).trim()
  return {
    words: key.split(' '),
    lead: EDGE_LEAD.exec(edges)?.[0] ?? '',
    trail: EDGE_TRAIL.exec(edges)?.[0] ?? '',
    output,
    isSnippet
  }
}

function foldWithMap(text: string): FoldedText {
  let folded = ''
  const starts: number[] = []
  const ends: number[] = []
  let offset = 0
  for (const char of text) {
    const piece = foldText(char)
    for (let index = 0; index < piece.length; index++) {
      starts.push(offset)
      ends.push(offset + char.length)
    }
    folded += piece
    offset += char.length
  }
  return { text: folded, starts, ends }
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function findMatches(folded: string, rule: Rule): Match[] {
  const body = rule.words.map(escapeRegExp).join(SEPARATOR)
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(rule.lead)}${body}${escapeRegExp(rule.trail)}(?![\\p{L}\\p{N}])`, 'gu')
  return [...folded.matchAll(pattern)].map((found) => {
    const start = found.index ?? 0
    return { start, end: start + found[0].length, rule }
  })
}

function pickMatches(matches: Match[]): Match[] {
  const sorted = [...matches].sort(
    (a, b) =>
      a.start - b.start ||
      b.end - b.start - (a.end - a.start) ||
      Number(b.rule.isSnippet) - Number(a.rule.isSnippet)
  )
  const picked: Match[] = []
  let cursor = 0
  for (const match of sorted) {
    if (match.start < cursor) continue
    picked.push(match)
    cursor = match.end
  }
  return picked
}

export function applyTextRules(text: string, entries: RuleEntry[], snippets: RuleSnippet[]): string {
  const source = text.normalize('NFC')
  const wholeKey = normalizeKey(source.replace(TRAILING_END, ''))
  const whole = wholeKey === '' ? undefined : snippets.find((item) => normalizeKey(item.trigger) === wholeKey)
  if (whole) return whole.expansion

  const rules = [
    ...entries.map((entry) => toRule(entry.phrase, entry.replacement ?? entry.phrase, false)),
    ...snippets.map((item) => toRule(item.trigger, item.expansion, true))
  ].filter((rule): rule is Rule => rule !== null)
  if (rules.length === 0) return source

  const folded = foldWithMap(source)
  const picked = pickMatches(rules.flatMap((rule) => findMatches(folded.text, rule)))
  let result = ''
  let last = 0
  for (const match of picked) {
    const from = folded.starts[match.start] ?? last
    const to = folded.ends[match.end - 1] ?? from
    result += source.slice(last, from) + match.rule.output
    last = to
  }
  return result + source.slice(last)
}
