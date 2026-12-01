import { describe, expect, it } from 'vitest'
import { parseCoachAnswer } from './coach-validation'
import { fakeCoachAnswer } from './fake-coach'

describe('the E2E fake coach', () => {
  it('quotes the first sample sentence so the answer passes validation', () => {
    const user = '<patterns>\n{}\n</patterns>\n\n<sentences>\n- Então tipo a gente precisa revisar\n- Outra frase aqui\n</sentences>'
    expect(parseCoachAnswer(fakeCoachAnswer(user), ['Então tipo a gente precisa revisar']).suggestions[0]?.youSaid).toBe('Então tipo a gente precisa revisar')
  })
})
