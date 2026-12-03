import { describe, expect, it } from 'vitest'
import { isEchoOfOthers, isSilenceHallucination } from './transcript-filters'

describe('recognizing phrases Whisper invents on silence', () => {
  it.each(['E aí', 'Obrigada.', 'Obrigado. Obrigado.', '...', 'Thank you.', 'Legendas pela comunidade Amara.org'])('drops "%s"', (text) => {
    expect(isSilenceHallucination(text)).toBe(true)
  })

  it.each(['E aí, tudo bem?', 'Obrigada pela reunião de hoje.', 'A pauta.'])('keeps "%s"', (text) => {
    expect(isSilenceHallucination(text)).toBe(false)
  })
})

describe('recognizing the microphone repeating the speakers', () => {
  const others = [
    { startedMs: 30_000, endMs: 35_000, text: 'A reunião de amanhã ficou para as dez, só que a sala grande está ocupada, entendeu?' },
    { startedMs: 35_000, endMs: 43_000, text: 'então a gente usa a sala do segundo andar. E o projetor também precisa de cabo novo.' }
  ]

  it('treats a misheard copy of the system sound as an echo', () => {
    const mine = { startedMs: 30_000, endMs: 35_000, text: 'A reunião de amanhã ficou para as dez, só que a sala grande está o cupado, entendeu?' }
    expect(isEchoOfOthers(mine, others)).toBe(true)
  })

  it('treats a short copy cut at another point as an echo', () => {
    expect(isEchoOfOthers({ startedMs: 7_000, endMs: 9_000, text: 'A pauta.' }, [{ startedMs: 7_000, endMs: 15_000, text: 'A pauta. Ela mandou a pauta ontem, com os horários,' }])).toBe(true)
  })

  it('keeps an answer that reuses a few of the words', () => {
    const mine = { startedMs: 44_000, endMs: 48_000, text: 'Beleza, então eu reservo a sala do terceiro andar hoje mesmo.' }
    expect(isEchoOfOthers(mine, others)).toBe(false)
  })

  it('keeps speech far from the matching system segment', () => {
    const mine = { startedMs: 120_000, endMs: 125_000, text: 'A reunião de amanhã ficou para as dez, só que a sala grande está ocupada, entendeu?' }
    expect(isEchoOfOthers(mine, others)).toBe(false)
  })
})
