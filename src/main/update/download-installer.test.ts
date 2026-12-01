import { mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { downloadInstaller } from './download-installer'

const URL = 'https://example.test/Dita-Setup.exe'
const file = Buffer.from('0123456789abcdefghij')
const server = setupServer()
const noWait = { sleep: async (): Promise<void> => undefined }

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

function cutAfter(bytes: Buffer): ReadableStream<Uint8Array> {
  let sent = false
  return new ReadableStream({
    async pull(controller) {
      if (!sent) {
        sent = true
        controller.enqueue(new Uint8Array(bytes))
        return
      }
      await new Promise((resolve) => setTimeout(resolve, 20))
      controller.error(new TypeError('terminated'))
    }
  })
}

function serveWithOneDrop(ranges: (string | null)[]): void {
  let calls = 0
  server.use(
    http.get(URL, ({ request }) => {
      calls++
      const range = request.headers.get('range')
      ranges.push(range)
      if (calls === 1) {
        return new HttpResponse(cutAfter(file.subarray(0, 8)), { headers: { 'Content-Length': String(file.length) } })
      }
      const start = Number(/bytes=(\d+)-/.exec(range ?? '')?.[1] ?? 0)
      const rest = file.subarray(start)
      return new HttpResponse(rest, { status: start > 0 ? 206 : 200, headers: { 'Content-Length': String(rest.length) } })
    })
  )
}

describe('downloading the installer', () => {
  it('saves the whole file when the connection holds', async () => {
    server.use(http.get(URL, () => new HttpResponse(file, { headers: { 'Content-Length': String(file.length) } })))
    const path = await downloadInstaller(URL, mkdtempSync(join(tmpdir(), 'dita-dl-')), noWait)
    expect(readFileSync(path)).toEqual(file)
  })

  it('finishes the file when the connection drops halfway', async () => {
    serveWithOneDrop([])
    const path = await downloadInstaller(URL, mkdtempSync(join(tmpdir(), 'dita-dl-')), noWait)
    expect(readFileSync(path)).toEqual(file)
  })

  it('asks only for the missing bytes after a drop', async () => {
    const ranges: (string | null)[] = []
    serveWithOneDrop(ranges)
    await downloadInstaller(URL, mkdtempSync(join(tmpdir(), 'dita-dl-')), noWait)
    expect(ranges).toEqual([null, 'bytes=8-'])
  })

  it('starts over when the server ignores the range', async () => {
    let calls = 0
    server.use(
      http.get(URL, () => {
        calls++
        if (calls === 1) return new HttpResponse(cutAfter(file.subarray(0, 8)), { headers: { 'Content-Length': String(file.length) } })
        return new HttpResponse(file, { headers: { 'Content-Length': String(file.length) } })
      })
    )
    const path = await downloadInstaller(URL, mkdtempSync(join(tmpdir(), 'dita-dl-')), noWait)
    expect(readFileSync(path)).toEqual(file)
  })

  it('throws after the last attempt and leaves no partial file behind', async () => {
    server.use(
      http.get(URL, () => new HttpResponse(cutAfter(file.subarray(0, 4)), { headers: { 'Content-Length': String(file.length) } }))
    )
    const dir = mkdtempSync(join(tmpdir(), 'dita-dl-'))
    await expect(downloadInstaller(URL, dir, { ...noWait, attempts: 3 })).rejects.toThrow('Download interrupted')
    expect(readdirSync(dir)).toEqual([])
  })

  it('does not retry when the file is missing', async () => {
    let calls = 0
    server.use(
      http.get(URL, () => {
        calls++
        return new HttpResponse(null, { status: 404 })
      })
    )
    await expect(downloadInstaller(URL, mkdtempSync(join(tmpdir(), 'dita-dl-')), noWait)).rejects.toThrow('404')
    expect(calls).toBe(1)
  })
})
