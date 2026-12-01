import { ARM_TIMEOUT_MS } from '@shared/practice'
import type { PracticeArmed } from '@shared/types'

export const TOO_SHORT_MESSAGE = 'Answer too short — try again'

export interface CapturedAnswer {
  dictationId: number
  rawText: string
  durationMs: number
  wav: Buffer
}

export type AnswerOutcome = 'accepted' | 'too-short'

export interface CaptureTarget {
  questionId: number
  language: string
}

export interface CaptureState {
  armed: PracticeArmed | null
  notice: string | null
}

export interface PracticeCaptureDeps {
  now: () => Date
  onChanged: () => void
  onAnswer: (questionId: number, answer: CapturedAnswer) => AnswerOutcome
}

export class PracticeCapture {
  private armed: (CaptureTarget & { expiresAt: number }) | null = null
  private claimed: CaptureTarget | null = null
  private notice: string | null = null

  constructor(private readonly deps: PracticeCaptureDeps) {}

  arm(target: CaptureTarget): void {
    this.armed = { ...target, expiresAt: this.deps.now().getTime() + ARM_TIMEOUT_MS }
    this.notice = null
    this.deps.onChanged()
  }

  cancel(): void {
    const changed = this.armed !== null || this.claimed !== null || this.notice !== null
    this.armed = null
    this.claimed = null
    this.notice = null
    if (changed) this.deps.onChanged()
  }

  cancelQuestion(questionId: number): void {
    if (this.armed?.questionId === questionId || this.claimed?.questionId === questionId) this.cancel()
  }

  state(): CaptureState {
    this.expire()
    return {
      armed: this.armed === null ? null : { questionId: this.armed.questionId, expiresAt: new Date(this.armed.expiresAt).toISOString() },
      notice: this.notice
    }
  }

  claim(): { language: string } | null {
    this.expire()
    if (this.armed === null) return null
    this.claimed = { questionId: this.armed.questionId, language: this.armed.language }
    return { language: this.armed.language }
  }

  deliver(answer: CapturedAnswer): boolean {
    const claimed = this.claimed
    this.claimed = null
    if (claimed === null) return false
    let outcome: AnswerOutcome
    try {
      outcome = this.deps.onAnswer(claimed.questionId, answer)
    } catch (error) {
      this.armed = null
      this.notice = null
      this.deps.onChanged()
      throw error
    }
    if (outcome === 'accepted') {
      if (this.armed?.questionId === claimed.questionId) this.armed = null
      this.notice = null
    } else {
      this.armed = { ...claimed, expiresAt: this.deps.now().getTime() + ARM_TIMEOUT_MS }
      this.notice = TOO_SHORT_MESSAGE
    }
    this.deps.onChanged()
    return true
  }

  release(): void {
    if (this.claimed === null) return
    this.claimed = null
    this.armed = null
    this.deps.onChanged()
  }

  private expire(): void {
    if (this.armed !== null && this.claimed === null && this.deps.now().getTime() >= this.armed.expiresAt) this.armed = null
  }
}
