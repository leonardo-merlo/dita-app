import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClipboard, FakeClipboardItem } from './fake-electron-clipboard'

const fake = vi.hoisted(() => ({
  current: null as ReturnType<typeof createFakeClipboard> | null,
  taps: [] as string[]
}))

vi.mock('electron', () => ({
  get clipboard() {
    return fake.current?.clipboard
  },
  ClipboardItem: FakeClipboardItem
}))

vi.mock('uiohook-napi', () => ({
  UiohookKey: { V: 'V', Ctrl: 'Ctrl' },
  uIOhook: {
    keyTap: (key: string): void => {
      fake.taps.push(`${key}:${String(fake.current?.entries()[0]?.['text/plain'])}`)
    }
  }
}))

vi.mock('node:timers/promises', () => ({ setTimeout: async (): Promise<void> => undefined }))

const { ClipboardPaster } = await import('./clipboard-paster')

let clipboard: ReturnType<typeof createFakeClipboard>

beforeEach(() => {
  clipboard = createFakeClipboard()
  fake.current = clipboard
  fake.taps = []
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})

describe('pasting a dictation', () => {
  it('pastes the text and puts a rich clipboard back', async () => {
    clipboard.setEntries([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])

    await new ClipboardPaster().paste('dictated')

    expect(clipboard.entries()).toEqual([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])
  })

  it('taps Ctrl+V while the dictated text is in the clipboard', async () => {
    await new ClipboardPaster().paste('dictated')

    expect(fake.taps).toEqual(['V:dictated'])
  })

  it('resolves and leaves the dictated text in the clipboard when the restore fails', async () => {
    clipboard.setEntries([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])
    clipboard.state.writeFails = true

    await expect(new ClipboardPaster().paste('dictated')).resolves.toBeUndefined()

    expect(await clipboard.clipboard.readText()).toBe('dictated')
  })

  it('leaves the text in the clipboard when asked to keep it', async () => {
    clipboard.setEntries([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])

    await new ClipboardPaster().paste('dictated', { keepInClipboard: true })

    expect(clipboard.entries()).toEqual([{ 'text/plain': 'dictated' }])
  })

  it('still pastes when the old clipboard cannot be read', async () => {
    clipboard.state.readFails = true

    await new ClipboardPaster().paste('dictated')

    expect(fake.taps).toEqual(['V:dictated'])
  })
})
