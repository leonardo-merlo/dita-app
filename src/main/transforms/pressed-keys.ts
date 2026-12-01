import { setTimeout as delay } from 'node:timers/promises'

const POLL_MS = 10

export type Sleep = (ms: number) => Promise<unknown>

export class PressedKeys {
  private readonly held = new Set<number>()

  keyDown(keycode: number): void {
    this.held.add(keycode)
  }

  keyUp(keycode: number): void {
    this.held.delete(keycode)
  }

  async waitForRelease(timeoutMs: number, sleep: Sleep = delay): Promise<boolean> {
    for (let waited = 0; this.held.size > 0 && waited < timeoutMs; waited += POLL_MS) {
      await sleep(POLL_MS)
    }
    if (this.held.size === 0) return true
    this.held.clear()
    return false
  }
}
