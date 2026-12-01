import { describe, expect, it } from 'vitest'
import type { ClipboardAccess } from '../paste/clipboard-access'
import { KeysHeldError, SelectionReader } from './selection-reader'

function createHarness(
  options: { copied?: string; copyAfterPolls?: number; keysReleased?: boolean; tapCopyThrows?: boolean } = {}
) {
  const events: string[] = []
  let content = 'original'
  let polls = 0
  let landed = false
  const clipboard: ClipboardAccess<string> = {
    save: async () => {
      events.push('save')
      return content
    },
    restore: async (saved) => {
      events.push(`restore:${saved}`)
      content = saved
    },
    clear: () => {
      events.push('clear')
      content = ''
    },
    readText: () => {
      polls++
      if (!landed && options.copied !== undefined && polls >= (options.copyAfterPolls ?? 1)) {
        landed = true
        content = options.copied
      }
      return content
    }
  }
  const reader = new SelectionReader({
    clipboard,
    waitForKeysReleased: async () => {
      events.push('released')
      return options.keysReleased ?? true
    },
    tapCopy: () => {
      events.push('copy')
      if (options.tapCopyThrows) throw new Error('keyboard hook failed')
    },
    sleep: async () => undefined
  })
  return { reader, events, pollCount: () => polls, setContent: (text: string) => void (content = text) }
}

describe('reading the selection', () => {
  it('returns the copied text', async () => {
    const harness = createHarness({ copied: 'selected text' })
    expect((await harness.reader.read()).text).toBe('selected text')
  })

  it('waits for release, saves and clears the clipboard before copying', async () => {
    const harness = createHarness({ copied: 'selected text' })
    await harness.reader.read()
    expect(harness.events).toEqual(['released', 'save', 'clear', 'copy'])
  })

  it('keeps polling until the copy lands', async () => {
    const harness = createHarness({ copied: 'late', copyAfterPolls: 5 })
    expect((await harness.reader.read()).text).toBe('late')
  })

  it('returns empty text when nothing is copied in time', async () => {
    const harness = createHarness()
    const capture = await harness.reader.read()
    expect([capture.text, harness.pollCount()]).toEqual(['', 20])
  })

  it('detects a selection equal to the old clipboard', async () => {
    const harness = createHarness({ copied: 'original' })
    expect((await harness.reader.read()).text).toBe('original')
  })
})

describe('restoring the clipboard', () => {
  it('restores the original clipboard when it still holds the selection', async () => {
    const harness = createHarness({ copied: 'selected text' })
    await (await harness.reader.read()).restore()
    expect(harness.events.at(-1)).toBe('restore:original')
  })

  it('leaves the clipboard alone when the user copied something else', async () => {
    const harness = createHarness({ copied: 'selected text' })
    const capture = await harness.reader.read()
    harness.setContent('something new')
    await capture.restore()
    expect(harness.events).not.toContain('restore:original')
  })

  it('restores the clipboard and rethrows when copying fails', async () => {
    const harness = createHarness({ tapCopyThrows: true })
    await expect(harness.reader.read()).rejects.toThrow('keyboard hook failed')
    expect(harness.events.at(-1)).toBe('restore:original')
  })
})

describe('refusing to copy while keys are held', () => {
  it('throws a KeysHeldError when the keys are not released', async () => {
    const harness = createHarness({ keysReleased: false })
    await expect(harness.reader.read()).rejects.toBeInstanceOf(KeysHeldError)
  })

  it('does not touch the clipboard or send Ctrl+C', async () => {
    const harness = createHarness({ keysReleased: false })
    await harness.reader.read().catch(() => undefined)
    expect(harness.events).toEqual(['released'])
  })
})
