import type { PersonalCoachModel } from './groq-personal-coach'
import type { AnswerCommentInput, ChatTurn, CoachPersona } from './personal-coach-prompt'

export const FAKE_COACH_REPLY = 'Fake coach reply: pause, then say the one thing.'
export const FAKE_ANSWER_COMMENT = 'Fake comment on your answer.'

/** Only used when TRANSCRIPTOR_FAKE_COACHES=1: answers every message with a fixed reply. */
export class FakePersonalCoach implements PersonalCoachModel {
  async reply(_system: string, _turns: ChatTurn[]): Promise<string> {
    return FAKE_COACH_REPLY
  }

  async commentOnAnswer(_coach: CoachPersona, _input: AnswerCommentInput): Promise<string> {
    return FAKE_ANSWER_COMMENT
  }
}
