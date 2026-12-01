import { CRITERIA } from '@shared/practice'
import type { PracticeModel } from './groq-practice'

export const FAKE_PRACTICE_SUMMARY = 'Fake feedback on your answer.'
export const FAKE_PRACTICE_SCORE = 75
export const FAKE_PRACTICE_REWRITE = 'A better version of your answer.'

/** Only used when TRANSCRIPTOR_FAKE_PRACTICE=1: scores every criterion 15, quotes the first 3 words of the answer and coaches with STAR. */
export function fakePracticeAnswer(user: string): Record<string, unknown> {
  const answer = /<answer>\n([\s\S]*?)\n<\/answer>/.exec(user)?.[1] ?? ''
  const quote = answer.split(/\s+/).slice(0, 3).join(' ')
  return {
    summary: FAKE_PRACTICE_SUMMARY,
    criteria: Object.fromEntries(CRITERIA.map((key) => [key, { score: 15, reason: 'Fake reason.' }])),
    strengths: ['Clear opening.'],
    fixes: [{ youSaid: quote, tryInstead: 'Start with the result.', why: 'It hooks the listener.' }],
    rewrite: FAKE_PRACTICE_REWRITE,
    progress: null,
    direction: {
      structure: {
        framework: 'star',
        why: 'The question asks about your experience.',
        steps: [
          { covered: true, tip: 'Good context.' },
          { covered: false, tip: 'Say what you had to do.' },
          { covered: true, tip: 'Clear actions.' },
          { covered: false, tip: 'End with a number.' }
        ]
      },
      missing: ['A result with a number.'],
      adjustments: [{ action: 'add', text: 'I cut the hiring time by half.', why: 'It proves the result.' }],
      selfQuestions: ['What number proved it worked?'],
      timing: { targetSeconds: 60, advice: 'Add one result to reach the target.' }
    }
  }
}

export class FakePractice implements PracticeModel {
  async score(_system: string, user: string): Promise<unknown> {
    return fakePracticeAnswer(user)
  }
}
