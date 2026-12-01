import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs'
import { dirname } from 'node:path'

export const MAX_LOG_BYTES = 1_000_000

export interface ErrorLog {
  write(source: string, error: unknown): void
}

const MAX_CAUSE_DEPTH = 3

export function describeError(error: unknown, depth = 0): string {
  if (!(error instanceof Error)) return typeof error === 'string' ? error : JSON.stringify(error)
  const own = error.stack ?? `${error.name}: ${error.message}`
  if (error.cause === undefined || depth >= MAX_CAUSE_DEPTH) return own
  return `${own}\nCaused by: ${describeError(error.cause, depth + 1)}`
}

/** Appends errors to a text file, keeping one previous file once it grows past MAX_LOG_BYTES. */
export function createErrorLog(filePath: string, now: () => Date): ErrorLog {
  return {
    write(source, error) {
      try {
        mkdirSync(dirname(filePath), { recursive: true })
        if (sizeOf(filePath) > MAX_LOG_BYTES) renameSync(filePath, `${filePath}.old`)
        appendFileSync(filePath, `[${now().toISOString()}] ${source}: ${describeError(error)}\n`)
      } catch {
        // Logging must never take the app down.
      }
    }
  }
}

function sizeOf(filePath: string): number {
  try {
    return statSync(filePath).size
  } catch {
    return 0
  }
}
