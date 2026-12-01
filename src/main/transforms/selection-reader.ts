import type { ClipboardAccess } from '../paste/clipboard-access'
import type { Sleep } from './pressed-keys'

export class KeysHeldError extends Error {
  constructor() {
    super('Release the shortcut keys and try again')
    this.name = 'KeysHeldError'
  }
}

export interface SelectionReaderDeps<Snapshot> {
  clipboard: ClipboardAccess<Snapshot>
  waitForKeysReleased: () => Promise<boolean>
  tapCopy: () => void
  sleep: Sleep
}

export interface SelectionCapture {
  text: string
  restore(): Promise<void>
}

const POLL_MS = 25
const COPY_TIMEOUT_MS = 500

export class SelectionReader<Snapshot> {
  constructor(private readonly deps: SelectionReaderDeps<Snapshot>) {}

  async read(): Promise<SelectionCapture> {
    if (!(await this.deps.waitForKeysReleased())) throw new KeysHeldError()
    const { clipboard } = this.deps
    const saved = await clipboard.save()
    let text = ''
    try {
      await clipboard.clear()
      this.deps.tapCopy()
      for (let waited = 0; text === '' && waited < COPY_TIMEOUT_MS; waited += POLL_MS) {
        await this.deps.sleep(POLL_MS)
        text = await clipboard.readText()
      }
    } catch (error) {
      await clipboard.restore(saved).catch(() => undefined)
      throw error
    }
    return {
      text,
      restore: async () => {
        const current = await clipboard.readText()
        if (current === '' || current === text) await clipboard.restore(saved)
      }
    }
  }
}
