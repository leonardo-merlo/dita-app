export function countWords(text: string): number {
  const trimmed = text.trim()
  return trimmed === '' ? 0 : trimmed.split(/\s+/).length
}

const IPC_ERROR_PREFIX = /^Error invoking remote method '[^']+': (?:\w*Error: )?/

export function messageOf(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return message.replace(IPC_ERROR_PREFIX, '')
}
