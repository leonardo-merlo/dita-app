import { DatabaseSync } from 'node:sqlite'
import { parentPort, workerData } from 'node:worker_threads'
import { messageOf } from '@shared/text'
import { computeInsights } from './compute-insights'
import type { WorkerRequest, WorkerResponse } from './insights-service'

const port = parentPort
if (!port) throw new Error('insights-worker must run in a worker thread')
const { dbPath } = workerData as { dbPath: string }

port.on('message', (message: WorkerRequest) => {
  let response: WorkerResponse
  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
    response = { id: message.id, ok: true, insights: computeInsights(db, message.request) }
  } catch (error) {
    response = { id: message.id, ok: false, error: messageOf(error) }
  } finally {
    db?.close()
  }
  port.postMessage(response)
})
