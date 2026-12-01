import { describe, expect, it } from 'vitest'
import type { OverlayState, Transform } from '@shared/types'
import { MissingApiKeyError } from '../transcription/transcriber'
import type { TextTransformer } from './groq-text-transformer'
import { OverlayPresenter } from '../windows/overlay-presenter'
import { KeysHeldError } from './selection-reader'
import { TransformController } from './transform-controller'

const POLISH: Transform = {
  id: 1,
  name: 'Polish',
  prompt: 'Polish it.',
  shortcut: 1,
  source: 'default',
  createdAt: '2026-11-11T00:00:00.000Z',
  updatedAt: '2026-11-11T00:00:00.000Z'
}

interface HarnessOptions {
  selection?: string
  readError?: Error
  transformer?: TextTransformer
  pasteError?: Error
  dictationBusy?: boolean
  transformGate?: Promise<void>
  restoreError?: Error
  clipboardError?: Error
  overlayFails?: (state: OverlayState) => boolean
}

function createHarness(options: HarnessOptions = {}) {
  const events: string[] = []
  const overlay: OverlayState[] = []
  const timers: Array<{ callback: () => void; ms: number; cancelled: boolean }> = []
  const state = { dictationBusy: options.dictationBusy ?? false, reads: 0 }
  const presenter = new OverlayPresenter(
    (overlayState) => {
      if (options.overlayFails?.(overlayState)) throw new Error('overlay broke')
      overlay.push(overlayState)
    },
    (callback, ms) => {
      const timer = { callback, ms, cancelled: false }
      timers.push(timer)
      return () => {
        timer.cancelled = true
      }
    }
  )
  const controller = new TransformController({
    findByShortcut: (shortcut) => (shortcut === 1 ? POLISH : null),
    selection: {
      read: async () => {
        state.reads++
        if (options.readError) throw options.readError
        return {
          text: options.selection ?? 'some text',
          restore: async () => {
            if (options.restoreError) throw options.restoreError
            events.push('restore')
          }
        }
      }
    },
    transformer: options.transformer ?? {
      transform: async (text, instruction) => {
        await options.transformGate
        return `${instruction} -> ${text}`
      }
    },
    paster: {
      paste: async (text) => {
        if (options.pasteError) throw options.pasteError
        events.push(`paste:${text}`)
      }
    },
    writeClipboard: (text) => {
      if (options.clipboardError) throw options.clipboardError
      events.push(`clipboard:${text}`)
    },
    isBusyElsewhere: () => state.dictationBusy,
    overlay: presenter
  })
  const fireHideTimer = (ms: number): void => {
    const timer = timers.find((candidate) => candidate.ms === ms && !candidate.cancelled)
    if (!timer) throw new Error('no hide timer')
    timer.callback()
  }
  return { controller, events, overlay, timers, state, fireHideTimer }
}

function failingWith(error: Error): TextTransformer {
  return {
    transform: async () => {
      throw error
    }
  }
}

describe('running a transform', () => {
  it('pastes the result and then restores the clipboard', async () => {
    const harness = createHarness()
    await harness.controller.runShortcut(1)
    expect(harness.events).toEqual(['paste:Polish it. -> some text', 'restore'])
  })

  it('shows transforming, then done', async () => {
    const harness = createHarness()
    await harness.controller.runShortcut(1)
    expect(harness.overlay).toEqual([{ kind: 'processing', activity: 'transform' }, { kind: 'done' }])
  })

  it('hides the overlay one second after done', async () => {
    const harness = createHarness()
    await harness.controller.runShortcut(1)
    harness.fireHideTimer(1_000)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'hidden' })
  })

  it('keeps the whitespace around the selection', async () => {
    const harness = createHarness({ selection: '\n  some text\n' })
    await harness.controller.runShortcut(1)
    expect(harness.events[0]).toBe('paste:\n  Polish it. -> some text\n')
  })

  it('keeps CRLF line breaks around the selection', async () => {
    const harness = createHarness({ selection: '\r\n  hi\r\n' })
    await harness.controller.runShortcut(1)
    expect(harness.events[0]).toBe('paste:\r\n  Polish it. -> hi\r\n')
  })

  it('accepts a selection of exactly 10,000 characters', async () => {
    const harness = createHarness({ selection: ` ${'x'.repeat(10_000)} ` })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'done' })
  })

  it('ignores a shortcut without a transform', async () => {
    const harness = createHarness()
    await harness.controller.runShortcut(7)
    expect(harness.state.reads).toBe(0)
  })
})

describe('when it cannot run', () => {
  it('ignores the shortcut while a dictation runs', async () => {
    const harness = createHarness({ dictationBusy: true })
    await harness.controller.runShortcut(1)
    expect(harness.state.reads).toBe(0)
  })

  it('ignores a second shortcut while a transform runs', async () => {
    let release = (): void => undefined
    const harness = createHarness({ transformGate: new Promise<void>((resolve) => (release = resolve)) })
    const first = harness.controller.runShortcut(1)
    await harness.controller.runShortcut(1)
    release()
    await first
    expect(harness.state.reads).toBe(1)
  })

  it('reports that it is busy while running', async () => {
    let release = (): void => undefined
    const harness = createHarness({ transformGate: new Promise<void>((resolve) => (release = resolve)) })
    const run = harness.controller.runShortcut(1)
    await Promise.resolve()
    const busyDuringRun = harness.controller.busy
    release()
    await run
    expect([busyDuringRun, harness.controller.busy]).toEqual([true, false])
  })
})

describe('transform errors', () => {
  it('asks to release the keys when they are still held', async () => {
    const harness = createHarness({ readError: new KeysHeldError() })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'error', message: 'Release the shortcut keys and try again', action: null })
  })

  it('reports a selection that could not be read', async () => {
    const harness = createHarness({ readError: new Error('uiohook failed') })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toMatchObject({ message: 'Could not read the selection' })
  })

  it('asks for a selection when nothing was copied', async () => {
    const harness = createHarness({ selection: '  ' })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'error', message: 'Select some text first', action: null })
  })

  it('restores the clipboard when nothing was copied', async () => {
    const harness = createHarness({ selection: '' })
    await harness.controller.runShortcut(1)
    expect(harness.events).toEqual(['restore'])
  })

  it('refuses a selection over 10,000 characters', async () => {
    const harness = createHarness({ selection: 'x'.repeat(10_001) })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toMatchObject({ message: 'Selection too long (max 10,000 characters)' })
  })

  it('points to settings when the API key is missing', async () => {
    const harness = createHarness({ transformer: failingWith(new MissingApiKeyError()) })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'error', message: 'Check your Groq API key in Settings', action: 'open-settings' })
  })

  it('leaves the text alone when the model fails', async () => {
    const harness = createHarness({ transformer: failingWith(new Error('timeout')) })
    await harness.controller.runShortcut(1)
    expect([harness.events, harness.overlay.at(-1)]).toEqual([
      ['restore'],
      { kind: 'error', message: 'Transform failed — your text was not changed', action: null }
    ])
  })

  it('leaves the result in the clipboard when pasting fails', async () => {
    const harness = createHarness({ pasteError: new Error('no focus') })
    await harness.controller.runShortcut(1)
    expect([harness.events, harness.overlay.at(-1)]).toEqual([
      ['clipboard:Polish it. -> some text'],
      { kind: 'error', message: 'Could not paste — the result is in your clipboard', action: null }
    ])
  })

  it('keeps errors visible for five seconds', async () => {
    const harness = createHarness({ selection: '' })
    await harness.controller.runShortcut(1)
    expect(harness.timers.map((timer) => timer.ms)).toEqual([5_000])
  })

  it('shows an error when something unexpected throws after the selection was read', async () => {
    const harness = createHarness({ overlayFails: (state) => state.kind === 'processing' })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toMatchObject({ message: 'Transform failed — your text was not changed' })
  })

  it('restores the clipboard after an unexpected throw', async () => {
    const harness = createHarness({ overlayFails: (state) => state.kind === 'processing' })
    await harness.controller.runShortcut(1)
    expect(harness.events).toEqual(['restore'])
  })

  it('resolves even when every overlay call throws', async () => {
    const harness = createHarness({ overlayFails: () => true })
    await expect(harness.controller.runShortcut(1)).resolves.toBeUndefined()
  })

  it('is not busy after a failed run', async () => {
    const harness = createHarness({ readError: new Error('boom') })
    await harness.controller.runShortcut(1)
    expect(harness.controller.busy).toBe(false)
  })

  it('shows done even when restoring the clipboard fails after a paste', async () => {
    const harness = createHarness({ restoreError: new Error('clipboard locked') })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'done' })
  })

  it('resolves when restoring the clipboard fails', async () => {
    const harness = createHarness({ selection: '', restoreError: new Error('clipboard locked') })
    await expect(harness.controller.runShortcut(1)).resolves.toBeUndefined()
  })

  it('says the text was not changed when the clipboard cannot be written either', async () => {
    const harness = createHarness({ pasteError: new Error('no focus'), clipboardError: new Error('locked') })
    await harness.controller.runShortcut(1)
    expect(harness.overlay.at(-1)).toEqual({
      kind: 'error',
      message: 'Could not paste the result — your text was not changed',
      action: null
    })
  })

  it('restores the clipboard when the paste and the clipboard write both fail', async () => {
    const harness = createHarness({ pasteError: new Error('no focus'), clipboardError: new Error('locked') })
    await harness.controller.runShortcut(1)
    expect(harness.events).toEqual(['restore'])
  })
})
