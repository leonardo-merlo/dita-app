import { describe, expect, it } from 'vitest'
import { TransformShortcuts, acceleratorFor, type ShortcutRegistrar } from './transform-shortcuts'

function createHarness(refuse: string[] = [], throwing: string[] = []) {
  const registered = new Map<string, () => void>()
  const registerCalls: string[] = []
  const pressed: number[] = []
  const refused = new Set(refuse)
  const registrar: ShortcutRegistrar = {
    register: (accelerator, callback) => {
      registerCalls.push(accelerator)
      if (throwing.includes(accelerator)) throw new Error('registration failed')
      if (refused.has(accelerator)) return false
      registered.set(accelerator, callback)
      return true
    },
    unregister: (accelerator) => void registered.delete(accelerator)
  }
  const shortcuts = new TransformShortcuts(registrar, (shortcut) => void pressed.push(shortcut))
  return {
    shortcuts,
    registered,
    registerCalls,
    pressed,
    allow: (accelerator: string) => void refused.delete(accelerator)
  }
}

describe('registering transform shortcuts', () => {
  it('builds the Electron accelerator', () => {
    expect(acceleratorFor(3)).toBe('Control+Alt+3')
  })

  it('registers each used shortcut', () => {
    const harness = createHarness()
    harness.shortcuts.sync([1, 4])
    expect([...harness.registered.keys()]).toEqual(['Control+Alt+1', 'Control+Alt+4'])
  })

  it('reports which shortcut was pressed', () => {
    const harness = createHarness()
    harness.shortcuts.sync([4])
    harness.registered.get('Control+Alt+4')?.()
    expect(harness.pressed).toEqual([4])
  })

  it('unregisters shortcuts that are no longer used', () => {
    const harness = createHarness()
    harness.shortcuts.sync([1, 4])
    harness.shortcuts.sync([4])
    expect([...harness.registered.keys()]).toEqual(['Control+Alt+4'])
  })

  it('does not register the same shortcut twice', () => {
    const harness = createHarness()
    harness.shortcuts.sync([2])
    harness.shortcuts.sync([2])
    expect(harness.registerCalls).toEqual(['Control+Alt+2'])
  })

  it('registers again after stop', () => {
    const harness = createHarness()
    harness.shortcuts.sync([2])
    harness.shortcuts.stop()
    harness.shortcuts.sync([2])
    expect([...harness.registered.keys()]).toEqual(['Control+Alt+2'])
  })
})

describe('refused shortcuts', () => {
  it('reports a shortcut the system refused', () => {
    const harness = createHarness(['Control+Alt+2'])
    harness.shortcuts.sync([1, 2])
    expect(harness.shortcuts.refused()).toEqual([2])
  })

  it('retries a refused shortcut on the next sync', () => {
    const harness = createHarness(['Control+Alt+2'])
    harness.shortcuts.sync([2])
    harness.allow('Control+Alt+2')
    harness.shortcuts.sync([2])
    expect([...harness.registered.keys()]).toEqual(['Control+Alt+2'])
  })

  it('forgets a refused shortcut that is no longer used', () => {
    const harness = createHarness(['Control+Alt+2'])
    harness.shortcuts.sync([2])
    harness.shortcuts.sync([])
    expect(harness.shortcuts.refused()).toEqual([])
  })

  it('treats a throwing registration as refused and keeps going', () => {
    const harness = createHarness([], ['Control+Alt+2'])
    harness.shortcuts.sync([1, 2, 3])
    expect([[...harness.registered.keys()], harness.shortcuts.refused()]).toEqual([
      ['Control+Alt+1', 'Control+Alt+3'],
      [2]
    ])
  })

  it('clears the refused list on stop', () => {
    const harness = createHarness(['Control+Alt+2'])
    harness.shortcuts.sync([2])
    harness.shortcuts.stop()
    expect(harness.shortcuts.refused()).toEqual([])
  })

  it('unregisters everything on stop', () => {
    const harness = createHarness()
    harness.shortcuts.sync([1, 2])
    harness.shortcuts.stop()
    expect(harness.registered.size).toBe(0)
  })
})
