import { describe, expect, it } from 'vitest'
import type { OverlayState } from '@shared/types'
import { OverlayPresenter } from './overlay-presenter'

function createPresenter() {
  const shown: OverlayState[] = []
  const timers: Array<{ callback: () => void; ms: number; cancelled: boolean }> = []
  const presenter = new OverlayPresenter(
    (state) => void shown.push(state),
    (callback, ms) => {
      const timer = { callback, ms, cancelled: false }
      timers.push(timer)
      return () => {
        timer.cancelled = true
      }
    }
  )
  const fireActiveTimers = (): void => {
    for (const timer of timers) if (!timer.cancelled) timer.callback()
  }
  return { presenter, shown, timers, fireActiveTimers }
}

describe('showing a timed state', () => {
  it('hides the overlay after the timer fires', () => {
    const { presenter, shown, fireActiveTimers } = createPresenter()
    presenter.showFor({ kind: 'done' }, 1_000)
    fireActiveTimers()
    expect(shown).toEqual([{ kind: 'done' }, { kind: 'hidden' }])
  })

  it('cancels the pending hide when a newer state is shown', () => {
    const { presenter, shown, fireActiveTimers } = createPresenter()
    presenter.showFor({ kind: 'done' }, 1_000)
    presenter.show({ kind: 'recording' })
    fireActiveTimers()
    expect(shown.at(-1)).toEqual({ kind: 'recording' })
  })

  it('replaces the pending hide when a newer timed state is shown', () => {
    const { presenter, timers, fireActiveTimers, shown } = createPresenter()
    presenter.showFor({ kind: 'done' }, 1_000)
    presenter.showFor({ kind: 'done' }, 5_000)
    fireActiveTimers()
    expect([timers.map((timer) => timer.cancelled), shown.filter((state) => state.kind === 'hidden').length]).toEqual([
      [true, false],
      1
    ])
  })
})
