import { createWriteStream, existsSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { setTimeout as delay } from 'node:timers/promises'

export interface DownloadOptions {
  attempts?: number
  stallTimeoutMs?: number
  sleep?: (ms: number) => Promise<unknown>
}

const DEFAULT_ATTEMPTS = 6
const DEFAULT_STALL_TIMEOUT_MS = 30_000

/**
 * Downloads the installer and, when the connection drops halfway, continues from the last byte
 * received (HTTP Range) instead of starting the ~120 MB file again.
 */
export async function downloadInstaller(url: string, tempDir: string, options: DownloadOptions = {}): Promise<string> {
  const attempts = options.attempts ?? DEFAULT_ATTEMPTS
  const sleep = options.sleep ?? delay
  const target = join(tempDir, `Dita Setup ${Date.now()}.exe`)
  let lastError: unknown = null
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await downloadOnce(url, target, options.stallTimeoutMs ?? DEFAULT_STALL_TIMEOUT_MS)
      return target
    } catch (error) {
      lastError = error
      if (error instanceof HttpError && error.status < 500) break
      if (attempt < attempts) await sleep(Math.min(attempt * 2_000, 10_000))
    }
  }
  if (existsSync(target)) unlinkSync(target)
  throw new Error(`Download interrupted: ${lastError instanceof Error ? lastError.message : String(lastError)}`)
}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Download failed with ${status}`)
  }
}

async function downloadOnce(url: string, target: string, stallTimeoutMs: number): Promise<void> {
  const received = existsSync(target) ? statSync(target).size : 0
  const controller = new AbortController()
  let stallTimer = setTimeout(() => controller.abort(new Error('No data received for a while')), stallTimeoutMs)
  const resetStallTimer = (): void => {
    clearTimeout(stallTimer)
    stallTimer = setTimeout(() => controller.abort(new Error('No data received for a while')), stallTimeoutMs)
  }
  try {
    const headers: Record<string, string> = { 'User-Agent': 'Dita-updater' }
    if (received > 0) headers['Range'] = `bytes=${received}-`
    const response = await fetch(url, { headers, signal: controller.signal })
    if (response.status === 416 && received > 0) return
    if (!response.ok || !response.body) throw new HttpError(response.status)
    const resumed = received > 0 && response.status === 206
    const expected = Number(response.headers.get('content-length'))
    let written = 0
    const watch = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        written += chunk.length
        resetStallTimer()
        callback(null, chunk)
      }
    })
    // fetch's DOM stream type and Node's web stream type describe the same object.
    const body = Readable.fromWeb(response.body as unknown as WebReadableStream<Uint8Array>)
    await pipeline(body, watch, createWriteStream(target, { flags: resumed ? 'a' : 'w' }), { signal: controller.signal })
    if (expected > 0 && written < expected) throw new Error('The connection closed before the download finished')
  } finally {
    clearTimeout(stallTimer)
  }
}
