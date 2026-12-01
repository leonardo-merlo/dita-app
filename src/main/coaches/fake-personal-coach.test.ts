import { describe, expect, it } from 'vitest'
import { FAKE_ANSWER_COMMENT, FAKE_COACH_REPLY, FakePersonalCoach } from './fake-personal-coach'

describe('the E2E fake coach', () => {
  it('answers every message with the fixed reply', async () => {
    await expect(new FakePersonalCoach().reply('system', [{ role: 'user', content: 'oi' }])).resolves.toBe(FAKE_COACH_REPLY)
  })

  it('answers every comment request with the fixed comment', async () => {
    const comment = new FakePersonalCoach().commentOnAnswer({ name: 'X', method: 'Y' }, { question: 'Q', answer: 'A', score: null, summary: null, language: 'pt' })
    await expect(comment).resolves.toBe(FAKE_ANSWER_COMMENT)
  })
})
