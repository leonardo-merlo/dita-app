export interface ClipboardAccess<Snapshot> {
  save(): Promise<Snapshot>
  restore(saved: Snapshot): Promise<void>
  clear(): void | Promise<void>
  readText(): string | Promise<string>
}
