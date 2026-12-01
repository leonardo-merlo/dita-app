import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFakeClipboard, FakeClipboardItem } from './fake-electron-clipboard'

const fake = vi.hoisted(() => ({ current: null as ReturnType<typeof createFakeClipboard> | null }))

vi.mock('electron', () => ({
  get clipboard() {
    return fake.current?.clipboard
  },
  ClipboardItem: FakeClipboardItem
}))

const { restoreClipboard, saveClipboard } = await import('./system-clipboard')

let clipboard: ReturnType<typeof createFakeClipboard>

beforeEach(() => {
  clipboard = createFakeClipboard()
  fake.current = clipboard
})

describe('saving and restoring a rich clipboard', () => {
  it('restores html content by rebuilding the items Electron refuses to take back', async () => {
    clipboard.setEntries([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])
    const saved = await saveClipboard()
    await clipboard.clipboard.writeText('dictated')

    await restoreClipboard(saved)

    expect(clipboard.entries()).toEqual([{ 'text/plain': 'hi', 'text/html': '<b>hi</b>' }])
  })

  it('keeps the readable formats when one format cannot be read', async () => {
    clipboard.setEntries([{ 'text/plain': 'hi', 'image/png': 'png-bytes' }])
    clipboard.state.unreadableTypes.add('image/png')
    const saved = await saveClipboard()

    await restoreClipboard(saved)

    expect(clipboard.entries()).toEqual([{ 'text/plain': 'hi' }])
  })

  it('falls back to plain text when no rich format can be read', async () => {
    clipboard.setEntries([{ 'image/png': 'png-bytes' }])
    clipboard.state.unreadableTypes.add('image/png')

    expect(await saveClipboard()).toEqual({ kind: 'text', text: '' })
  })
})

describe('saving and restoring a plain-text clipboard', () => {
  it('restores the saved text', async () => {
    clipboard.setEntries([{ 'text/plain': 'before' }])
    const saved = await saveClipboard()
    await clipboard.clipboard.writeText('dictated')

    await restoreClipboard(saved)

    expect(await clipboard.clipboard.readText()).toBe('before')
  })
})
