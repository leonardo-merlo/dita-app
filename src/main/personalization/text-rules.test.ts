import { describe, expect, it } from 'vitest'
import { applyTextRules, type RuleEntry, type RuleSnippet } from './text-rules'

const word = (phrase: string, replacement: string | null = null): RuleEntry => ({ phrase, replacement })
const snippet = (trigger: string, expansion: string): RuleSnippet => ({ trigger, expansion })
const email = snippet('my email address', 'alex@example.com')

describe('vocabulary spelling', () => {
  it('rewrites a word to its stored spelling', () => {
    expect(applyTextRules('usamos supabase hoje', [word('Supabase')], [])).toBe('usamos Supabase hoje')
  })

  it('ignores accents when matching', () => {
    expect(applyTextRules('reuniao amanha', [word('Reunião')], [])).toBe('Reunião amanha')
  })

  it('matches whole words only', () => {
    expect(applyTextRules('supabases', [word('Supabase')], [])).toBe('supabases')
  })

  it('matches a phrase spoken without its inner punctuation', () => {
    expect(applyTextRules('abre o controladoria browser', [word('controladoria-browser')], [])).toBe('abre o controladoria-browser')
  })
})

describe('replacements', () => {
  it('replaces a phrase', () => {
    expect(applyTextRules('btw I am late', [word('btw', 'by the way')], [])).toBe('by the way I am late')
  })

  it('replaces every occurrence', () => {
    expect(applyTextRules('btw and btw', [word('btw', 'by the way')], [])).toBe('by the way and by the way')
  })
})

describe('snippets', () => {
  it('expands a trigger in the middle of a dictation', () => {
    expect(applyTextRules('me manda no my email address amanhã', [], [email])).toBe('me manda no alex@example.com amanhã')
  })

  it('tolerates punctuation between the trigger words', () => {
    expect(applyTextRules('Send it to my, email address.', [], [email])).toBe('Send it to alex@example.com.')
  })

  it('ignores case in the trigger', () => {
    expect(applyTextRules('MY EMAIL ADDRESS please', [], [email])).toBe('alex@example.com please')
  })

  it('returns only the expansion when the dictation is just the trigger', () => {
    expect(applyTextRules('  My email address! ', [], [email])).toBe('alex@example.com')
  })
})

describe('rule priority', () => {
  it('prefers the longer phrase at the same position', () => {
    expect(applyTextRules('write my email address now', [word('my email', 'ME')], [email])).toBe('write alex@example.com now')
  })

  it('prefers a snippet over a dictionary phrase of the same length', () => {
    expect(applyTextRules('please plan first now', [word('plan first', 'Plan First')], [snippet('plan first', 'PROMPT')])).toBe(
      'please PROMPT now'
    )
  })

  it('never matches the output of another rule', () => {
    expect(applyTextRules('say the tip please', [word('Supabase')], [snippet('the tip', 'use supabase daily')])).toBe(
      'say use supabase daily please'
    )
  })

  it('returns the text unchanged without rules', () => {
    expect(applyTextRules('nada muda aqui.', [], [])).toBe('nada muda aqui.')
  })
})

describe('text edge cases', () => {
  it('keeps accents outside the match in decomposed input', () => {
    expect(applyTextRules('reunião amanhã', [word('Reunião')], [])).toBe('Reunião amanhã')
  })

  it('matches accented text against a plain rule', () => {
    expect(applyTextRules('vou à reunião às 10', [word('Reuniao')], [])).toBe('vou à Reuniao às 10')
  })

  it('maps positions correctly next to emoji', () => {
    expect(applyTextRules('🎉supabase🎉 ok', [word('Supabase')], [])).toBe('🎉Supabase🎉 ok')
  })

  it('matches phrases with regex characters', () => {
    expect(applyTextRules('eu uso c++ e node.js', [word('C++'), word('Node.js')], [])).toBe('eu uso C++ e Node.js')
  })

  it('inserts replacement patterns literally', () => {
    expect(applyTextRules('say sig', [], [snippet('sig', '$& $1')])).toBe('say $& $1')
  })

  it('treats a line break as a separator', () => {
    expect(applyTextRules('my email\naddress', [], [email])).toBe('alex@example.com')
  })
})

describe('phrases with edge punctuation', () => {
  it('keeps the trailing period of an abbreviation', () => {
    expect(applyTextRules('the U.S. economy', [word('U.S.')], [])).toBe('the U.S. economy')
  })

  it('tolerates interior separators while requiring the trailing period', () => {
    expect(applyTextRules('the u s. economy', [word('U.S.')], [])).toBe('the U.S. economy')
  })

  it('replaces an abbreviation including its trailing period', () => {
    expect(applyTextRules('e.g. Supabase', [word('e.g.', 'for example')], [])).toBe('for example Supabase')
  })

  it('does not match a leading-dot phrase without the dot', () => {
    expect(applyTextRules('the net result', [word('.NET')], [])).toBe('the net result')
  })

  it('matches a leading-dot phrase with the dot', () => {
    expect(applyTextRules('I use .net daily', [word('.NET')], [])).toBe('I use .NET daily')
  })
})
