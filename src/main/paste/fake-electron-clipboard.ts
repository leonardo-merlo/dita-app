type Payload = string | Blob | { title: string; url: string }

// Mirrors Electron 45: items handed out by read() are refused by write(), only new ones are accepted.
export class FakeClipboardItem {
  readonly types: string[]
  readonly fromRead: boolean

  constructor(
    readonly data: Record<string, Payload>,
    fromRead = false,
    private readonly unreadable: ReadonlySet<string> = new Set()
  ) {
    this.types = Object.keys(data)
    this.fromRead = fromRead
  }

  async getType(type: string): Promise<Payload> {
    if (!(type in this.data) || this.unreadable.has(type)) throw new Error(`cannot read ${type}`)
    return this.data[type]
  }
}

export function createFakeClipboard() {
  let entries: Record<string, Payload>[] = [{ 'text/plain': '' }]
  const state = {
    writeFails: false,
    readFails: false,
    unreadableTypes: new Set<string>()
  }

  const clipboard = {
    async read(): Promise<FakeClipboardItem[]> {
      if (state.readFails) throw new Error('read failed')
      return entries.map((data) => new FakeClipboardItem(data, true, state.unreadableTypes))
    },
    async readText(): Promise<string> {
      const text = entries[0]?.['text/plain']
      return typeof text === 'string' ? text : ''
    },
    async write(items: FakeClipboardItem[]): Promise<void> {
      if (state.writeFails) throw new Error('write failed')
      if (items.some((item) => item.fromRead)) {
        throw new Error(
          'clipboard.write cannot accept a ClipboardItem returned from clipboard.read() — construct a new ClipboardItem to write.'
        )
      }
      entries = items.map((item) => ({ ...item.data }))
    },
    async writeText(text: string): Promise<void> {
      entries = [{ 'text/plain': text }]
    },
    clear(): void {
      entries = [{ 'text/plain': '' }]
    }
  }

  return {
    clipboard,
    state,
    setEntries(next: Record<string, Payload>[]): void {
      entries = next
    },
    entries: (): Record<string, Payload>[] => entries
  }
}
