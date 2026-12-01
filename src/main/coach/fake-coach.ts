import type { CoachModel } from './groq-coach'

export const FAKE_COACH_SUMMARY = 'Fake review of your week.'

/** Only used when TRANSCRIPTOR_FAKE_COACH=1: answers like the AI, quoting the first sample sentence. */
export function fakeCoachAnswer(user: string): Record<string, unknown> {
  const first = /<sentences>\n- (.+)/.exec(user)?.[1] ?? ''
  return {
    summary: FAKE_COACH_SUMMARY,
    progress: null,
    suggestions: [{ youSaid: first, tryInstead: 'Say it in fewer words.', why: 'Shorter is clearer.' }],
    alternatives: [{ expression: 'tipo', options: ['por exemplo', 'como'] }],
    tips: ['Start with the conclusion.', 'Pause instead of saying tipo.'],
    focusOptions: [
      { kind: 'expression', expression: 'tipo', title: 'Say tipo less', why: 'It fills pauses.' },
      { kind: 'averageSentence', expression: null, title: 'Shorter sentences', why: 'They are easier to follow.' },
      { kind: 'longSentences', expression: null, title: 'Fewer long sentences', why: 'Long sentences lose people.' }
    ]
  }
}

export class FakeCoach implements CoachModel {
  async review(_system: string, user: string): Promise<unknown> {
    return fakeCoachAnswer(user)
  }
}
