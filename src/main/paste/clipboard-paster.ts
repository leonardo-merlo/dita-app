import { setTimeout as delay } from 'node:timers/promises'
import { clipboard } from 'electron'
import { uIOhook, UiohookKey } from 'uiohook-napi'
import type { PasteOptions, Paster } from '../dictation/dictation-controller'
import { restoreClipboard, saveClipboard, type SavedClipboard } from './system-clipboard'

const BEFORE_PASTE_MS = 40
export const CLIPBOARD_RESTORE_DELAY_MS = 300

export class ClipboardPaster implements Paster {
  private queue: Promise<void> = Promise.resolve()

  paste(text: string, options: PasteOptions = { keepInClipboard: false }): Promise<void> {
    const run = this.queue.then(() => this.pasteNow(text, options))
    this.queue = run.catch(() => undefined)
    return run
  }

  private async pasteNow(text: string, options: PasteOptions): Promise<void> {
    const saved = options.keepInClipboard ? null : await saveClipboard().catch(() => null)
    try {
      await clipboard.writeText(text)
      await delay(BEFORE_PASTE_MS)
      uIOhook.keyTap(UiohookKey.V, [UiohookKey.Ctrl])
      await delay(CLIPBOARD_RESTORE_DELAY_MS)
    } finally {
      if (saved !== null) await restoreIfUntouched(saved, text)
    }
  }
}

// The paste already happened by now, so a failed restore only means the pasted text stays in the
// clipboard. It must never surface as a paste error.
async function restoreIfUntouched(saved: SavedClipboard, pasted: string): Promise<void> {
  try {
    if ((await clipboard.readText()) === pasted) await restoreClipboard(saved)
  } catch (error) {
    console.error('[paste] could not restore the clipboard:', error)
  }
}
