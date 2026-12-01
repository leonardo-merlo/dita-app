import { describe, expect, it } from 'vitest'
import { PressedKeys } from './pressed-keys'

describe('waiting for keys to be released', () => {
  it('resolves at once when no key is held', async () => {
    const keys = new PressedKeys()
    let sleeps = 0
    await keys.waitForRelease(1_000, async () => void sleeps++)
    expect(sleeps).toBe(0)
  })

  it('returns true when every key was released', async () => {
    const keys = new PressedKeys()
    keys.keyDown(29)
    expect(await keys.waitForRelease(1_000, async () => keys.keyUp(29))).toBe(true)
  })

  it('counts a repeated key press released once as released', async () => {
    const keys = new PressedKeys()
    keys.keyDown(29)
    keys.keyDown(29)
    keys.keyUp(29)
    expect(await keys.waitForRelease(1_000, async () => undefined)).toBe(true)
  })

  it('returns false on timeout and forgets the held keys', async () => {
    const keys = new PressedKeys()
    keys.keyDown(29)
    const first = await keys.waitForRelease(100, async () => undefined)
    const second = await keys.waitForRelease(100, async () => undefined)
    expect([first, second]).toEqual([false, true])
  })

  it('waits until every held key is released', async () => {
    const keys = new PressedKeys()
    keys.keyDown(29)
    keys.keyDown(56)
    let sleeps = 0
    await keys.waitForRelease(1_000, async () => {
      sleeps++
      if (sleeps === 2) keys.keyUp(29)
      if (sleeps === 3) keys.keyUp(56)
    })
    expect(sleeps).toBe(3)
  })

  it('gives up after the timeout', async () => {
    const keys = new PressedKeys()
    keys.keyDown(29)
    let sleeps = 0
    await keys.waitForRelease(100, async () => void sleeps++)
    expect(sleeps).toBe(10)
  })
})
