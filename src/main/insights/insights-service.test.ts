import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Insights, InsightsRequest } from '@shared/types'
import { INSIGHTS_FAILED_MESSAGE, INSIGHTS_SUPERSEDED_MESSAGE, InsightsService, type InsightsWorker, type WorkerRequest } from './insights-service'

const REQUEST: InsightsRequest = { period: '30d', now: '2026-11-11T12:00:00.000Z', fillerWords: [], typingWpm: 40 }
const INSIGHTS = { period: '30d' } as unknown as Insights

class FakeWorker implements InsightsWorker {
  readonly posted: WorkerRequest[] = []
  terminated = false
  private readonly listeners = new Map<string, Array<(value: unknown) => void>>()

  postMessage(message: WorkerRequest): void {
    this.posted.push(message)
  }

  on(event: 'message' | 'error' | 'exit', listener: (value: unknown) => void): this {
    this.listeners.set(event, [...(this.listeners.get(event) ?? []), listener])
    return this
  }

  emit(event: 'message' | 'error' | 'exit', value: unknown): void {
    for (const listener of this.listeners.get(event) ?? []) listener(value)
  }

  terminate(): Promise<number> {
    this.terminated = true
    return Promise.resolve(0)
  }
}

let workers: FakeWorker[]
let service: InsightsService

beforeEach(() => {
  workers = []
  service = new InsightsService({
    createWorker: () => {
      const worker = new FakeWorker()
      workers.push(worker)
      return worker
    },
    timeoutMs: 1000
  })
})

afterEach(() => {
  service.dispose()
  vi.useRealTimers()
})

function answerLast(response: Record<string, unknown>): void {
  const worker = workers.at(-1)
  const id = worker?.posted.at(-1)?.id
  worker?.emit('message', { id, ...response })
}

describe('asking the worker', () => {
  it('resolves with the worker answer', async () => {
    const pending = service.get(REQUEST)
    answerLast({ ok: true, insights: INSIGHTS })
    await expect(pending).resolves.toBe(INSIGHTS)
  })

  it('sends the request to the worker', () => {
    void service.get(REQUEST).catch(() => undefined)
    expect(workers[0]?.posted[0]?.request).toEqual(REQUEST)
  })

  it('reuses one worker for several requests', () => {
    void service.get(REQUEST).catch(() => undefined)
    void service.get(REQUEST).catch(() => undefined)
    expect(workers).toHaveLength(1)
  })
})

describe('worker failures', () => {
  it('rejects with a plain message when the worker reports an error', async () => {
    const pending = service.get(REQUEST)
    answerLast({ ok: false, error: 'no such table: dictations' })
    await expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
  })

  it('rejects pending requests and starts a new worker after an exit', async () => {
    const pending = service.get(REQUEST)
    workers[0]?.emit('exit', 1)
    await expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    void service.get(REQUEST).catch(() => undefined)
    expect(workers).toHaveLength(2)
  })

  it('times out and terminates the worker', async () => {
    vi.useFakeTimers()
    const pending = service.get(REQUEST)
    const assertion = expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
    expect(workers[0]?.terminated).toBe(true)
  })

  it('terminates the worker when disposed', () => {
    void service.get(REQUEST).catch(() => undefined)
    service.dispose()
    expect(workers[0]?.terminated).toBe(true)
  })
})

describe('queueing requests', () => {
  const NEWER: InsightsRequest = { ...REQUEST, period: '7d' }
  const NEWEST: InsightsRequest = { ...REQUEST, period: 'all' }

  it('posts only the request in flight while another waits', () => {
    void service.get(REQUEST).catch(() => undefined)
    void service.get(NEWER).catch(() => undefined)
    expect(workers[0]?.posted).toHaveLength(1)
  })

  it('rejects an older waiting request when a newer one arrives', async () => {
    void service.get(REQUEST).catch(() => undefined)
    const older = service.get(NEWER)
    void service.get(NEWEST).catch(() => undefined)
    await expect(older).rejects.toThrow(INSIGHTS_SUPERSEDED_MESSAGE)
  })

  it('posts the waiting request after the first answer', () => {
    void service.get(REQUEST).catch(() => undefined)
    void service.get(NEWER).catch(() => undefined)
    answerLast({ ok: true, insights: INSIGHTS })
    expect(workers[0]?.posted.map((message) => message.request)).toEqual([REQUEST, NEWER])
  })

  it('starts the timer of a waiting request only when it is posted', async () => {
    vi.useFakeTimers()
    void service.get(REQUEST).catch(() => undefined)
    const waiting = service.get(NEWER)
    let rejected = false
    waiting.catch(() => {
      rejected = true
    })
    await vi.advanceTimersByTimeAsync(900)
    answerLast({ ok: true, insights: INSIGHTS })
    await vi.advanceTimersByTimeAsync(900)
    expect(rejected).toBe(false)
    await vi.advanceTimersByTimeAsync(100)
    expect(rejected).toBe(true)
  })
})

describe('recovering', () => {
  it('rejects when the worker emits an error', async () => {
    const pending = service.get(REQUEST)
    workers[0]?.emit('error', new Error('boom'))
    await expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
  })

  it('creates a new worker after a timeout', async () => {
    vi.useFakeTimers()
    const pending = service.get(REQUEST)
    const assertion = expect(pending).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    await vi.advanceTimersByTimeAsync(1000)
    await assertion
    void service.get(REQUEST).catch(() => undefined)
    expect(workers).toHaveLength(2)
  })

  it('rejects without creating a worker after dispose', async () => {
    service.dispose()
    await expect(service.get(REQUEST)).rejects.toThrow(INSIGHTS_FAILED_MESSAGE)
    expect(workers).toHaveLength(0)
  })
})
