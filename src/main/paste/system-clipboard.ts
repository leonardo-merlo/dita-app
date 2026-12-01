import { clipboard, ClipboardItem, type ClipboardBookmark } from 'electron'
import type { ClipboardAccess } from './clipboard-access'

export type ClipboardEntry = Record<string, Blob | ClipboardBookmark>

export type SavedClipboard = { kind: 'text'; text: string } | { kind: 'rich'; entries: ClipboardEntry[] }

// Electron refuses to write back the items clipboard.read() returns, so the payloads are copied out
// now and wrapped in new ClipboardItems on restore.
async function copyEntry(item: ClipboardItem): Promise<ClipboardEntry> {
  const entry: ClipboardEntry = {}
  for (const type of item.types) {
    try {
      entry[type] = await item.getType(type)
    } catch {
      // A format the platform lists but cannot hand over is skipped; the rest is still kept.
    }
  }
  return entry
}

export async function saveClipboard(): Promise<SavedClipboard> {
  const items = await clipboard.read()
  if (items.some((item) => item.types.some((type) => type !== 'text/plain'))) {
    const entries = (await Promise.all(items.map(copyEntry))).filter((entry) => Object.keys(entry).length > 0)
    if (entries.length > 0) return { kind: 'rich', entries }
  }
  return { kind: 'text', text: await clipboard.readText() }
}

export async function restoreClipboard(saved: SavedClipboard): Promise<void> {
  if (saved.kind === 'rich') await clipboard.write(saved.entries.map((entry) => new ClipboardItem(entry)))
  else await clipboard.writeText(saved.text)
}

export const systemClipboard: ClipboardAccess<SavedClipboard> = {
  save: saveClipboard,
  restore: restoreClipboard,
  clear: () => clipboard.clear(),
  readText: () => clipboard.readText()
}
