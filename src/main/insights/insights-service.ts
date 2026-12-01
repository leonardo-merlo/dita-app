import { messageOf } from '@shared/text'
import type { Insights, InsightsRequest } from '@shared/types'

export const INSIGHTS_FAILED_MESSAGE = 'Could not analyze your dictations'
export const INSIGHTS_SUPERSEDED_MESSAGE = 'A newer insights request replaced this one'
export const INSIGHTS_TIMEOUT_MS = 20_000

export interface WorkerRequest {
  id: number
  request: InsightsRequest
}

export type WorkerResponse = { id: number; ok: true; insights: Insights } | { id: number; ok: false; error: string }

export interface InsightsWorker {
  postMessage(message: WorkerRequest): void
  on(event: 'message' | 'error' | 'exit', listener: (value: unknown) => void): unknown
  terminate(): Promise<number>
}

export interface InsightsServiceDeps {
  createWorker: () => InsightsWorker
  timeoutMs?: number
  log?: (message: string) => void
}


interface Entry {
  id: number
  request: InsightsRequest
  resolve: (insights: Insights) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout> | null
}

function isWorkerResponse(value: unknown): value is WorkerResponse {
  return typeof value === 'object' && value !== null && typeof (value as { id?: unknown }).id === 'number' && typeof (value as { ok?: unknown }).ok === 'boolean'
}

export class InsightsService {
  private worker: InsightsWorker | null = null
  private disposed = false
  private nextId = 1
  private inFlight: Entry | null = null
  private waiting: Entry | null = null

  constructor(private readonly deps: InsightsServiceDeps) {}

  get(request: InsightsRequest): Promise<Insights> {
    if (this.disposed) return Promise.reject(new Error(INSIGHTS_FAILED_MESSAGE))
    const worker = this.ensureWorker()
    return new Promise<Insights>((resolve, reject) => {
      const entry: Entry = { id: this.nextId++, request, resolve, reject, timer: null }
      if (!this.inFlight) {
        this.start(worker, entry)
        return
      }
      this.waiting?.reject(new Error(INSIGHTS_SUPERSEDED_MESSAGE))
      this.waiting = entry
    })
  }

  dispose(): void {
    this.disposed = true
    if (this.worker) this.reset(this.worker, 'Insights service stopped')
  }

  private ensureWorker(): InsightsWorker {
    if (this.worker) return this.worker
    const worker = this.deps.createWorker()
    worker.on('message', (message) => this.settle(worker, message))
    worker.on('error', (error) => this.reset(worker, messageOf(error)))
    worker.on('exit', () => this.reset(worker, 'Insights worker exited'))
    this.worker = worker
    return worker
  }

  private start(worker: InsightsWorker, entry: Entry): void {
    this.inFlight = entry
    try {
      worker.postMessage({ id: entry.id, request: entry.request })
    } catch (error) {
      this.reset(worker, messageOf(error))
      return
    }
    entry.timer = setTimeout(() => this.reset(worker, 'Insights worker timed out'), this.deps.timeoutMs ?? INSIGHTS_TIMEOUT_MS)
  }

  private settle(worker: InsightsWorker, message: unknown): void {
    if (this.worker !== worker || !isWorkerResponse(message)) return
    const entry = this.inFlight
    if (!entry || entry.id !== message.id) return
    if (entry.timer) clearTimeout(entry.timer)
    this.inFlight = null
    if (message.ok) {
      entry.resolve(message.insights)
    } else {
      this.deps.log?.(message.error)
      entry.reject(new Error(INSIGHTS_FAILED_MESSAGE))
    }
    const next = this.waiting
    this.waiting = null
    if (next) this.start(worker, next)
  }

  private reset(worker: InsightsWorker, reason: string): void {
    if (this.worker !== worker) return
    this.worker = null
    this.deps.log?.(reason)
    for (const entry of [this.inFlight, this.waiting]) {
      if (!entry) continue
      if (entry.timer) clearTimeout(entry.timer)
      entry.reject(new Error(INSIGHTS_FAILED_MESSAGE))
    }
    this.inFlight = null
    this.waiting = null
    worker.terminate().catch(() => undefined)
  }
}
