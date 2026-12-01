import type { OverlayState } from '@shared/types'

export interface OverlayDisplay {
  show(state: OverlayState): void
  showFor(state: OverlayState, ms: number): void
}

export class OverlayPresenter implements OverlayDisplay {
  private cancelHide: (() => void) | null = null

  constructor(
    private readonly showState: (state: OverlayState) => void,
    private readonly setTimer: (callback: () => void, ms: number) => () => void
  ) {}

  show(state: OverlayState): void {
    this.cancelHide?.()
    this.cancelHide = null
    this.showState(state)
  }

  showFor(state: OverlayState, ms: number): void {
    this.show(state)
    this.cancelHide = this.setTimer(() => {
      this.cancelHide = null
      this.showState({ kind: 'hidden' })
    }, ms)
  }
}
