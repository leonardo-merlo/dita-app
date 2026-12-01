import { describe, expect, it } from 'vitest'
import { TAKE_OVER_ATTEMPTS, TAKE_OVER_REQUEST, acquireInstanceLock, isTakeOverRequest, type InstanceLockDeps } from './single-instance'

function fakeDeps(results: boolean[]): InstanceLockDeps & { calls: () => number } {
  let calls = 0
  return {
    requestLock: () => results[Math.min(calls++, results.length - 1)] ?? false,
    sleep: async () => undefined,
    calls: () => calls
  }
}

describe('instance lock', () => {
  it('returns true when the lock is free', async () => {
    await expect(acquireInstanceLock(false, fakeDeps([true]))).resolves.toBe(true)
  })

  it('gives up at once without take-over', async () => {
    const deps = fakeDeps([false, true])
    await acquireInstanceLock(false, deps)
    expect(deps.calls()).toBe(1)
  })

  it('waits for the old instance to release the lock when taking over', async () => {
    await expect(acquireInstanceLock(true, fakeDeps([false, false, true]))).resolves.toBe(true)
  })

  it('stops retrying after the last attempt', async () => {
    const deps = fakeDeps([false])
    await expect(acquireInstanceLock(true, deps)).resolves.toBe(false)
    expect(deps.calls()).toBe(TAKE_OVER_ATTEMPTS + 1)
  })
})

describe('take-over request', () => {
  it('recognizes the take-over request', () => {
    expect(isTakeOverRequest(TAKE_OVER_REQUEST)).toBe(true)
  })

  it.each([undefined, null, {}, { transcriptorTakeOver: 'yes' }, 'transcriptorTakeOver'])('ignores %s', (data) => {
    expect(isTakeOverRequest(data)).toBe(false)
  })
})
