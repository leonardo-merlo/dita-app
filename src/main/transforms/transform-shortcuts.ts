export interface ShortcutRegistrar {
  register(accelerator: string, callback: () => void): boolean
  unregister(accelerator: string): void
}

export function acceleratorFor(shortcut: number): string {
  return `Control+Alt+${shortcut}`
}

export class TransformShortcuts {
  private readonly registered = new Set<number>()
  private readonly refusedShortcuts = new Set<number>()

  constructor(
    private readonly registrar: ShortcutRegistrar,
    private readonly onPressed: (shortcut: number) => void
  ) {}

  sync(shortcuts: number[]): void {
    const wanted = new Set(shortcuts)
    for (const shortcut of [...this.registered]) {
      if (wanted.has(shortcut)) continue
      this.registrar.unregister(acceleratorFor(shortcut))
      this.registered.delete(shortcut)
    }
    this.refusedShortcuts.clear()
    for (const shortcut of [...wanted].sort((a, b) => a - b)) {
      if (this.registered.has(shortcut)) continue
      if (this.tryRegister(shortcut)) this.registered.add(shortcut)
      else this.refusedShortcuts.add(shortcut)
    }
  }

  private tryRegister(shortcut: number): boolean {
    try {
      return this.registrar.register(acceleratorFor(shortcut), () => this.onPressed(shortcut))
    } catch {
      return false
    }
  }

  refused(): number[] {
    return [...this.refusedShortcuts].sort((a, b) => a - b)
  }

  stop(): void {
    for (const shortcut of this.registered) this.registrar.unregister(acceleratorFor(shortcut))
    this.registered.clear()
    this.refusedShortcuts.clear()
  }
}
