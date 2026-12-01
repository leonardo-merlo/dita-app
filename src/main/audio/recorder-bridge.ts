import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type { AudioRecorder, RecordedAudio } from '../dictation/dictation-controller'

const START_TIMEOUT_MS = 5_000
const STOP_TIMEOUT_MS = 10_000

interface Pending<T> {
  resolve: (value: T) => void
  reject: (error: Error) => void
}

export class RecorderBridge implements AudioRecorder {
  private pendingStart: Pending<void> | null = null
  private pendingStop: Pending<RecordedAudio> | null = null

  constructor(
    private readonly getWindow: () => BrowserWindow | null,
    onLevel: (level: number) => void
  ) {
    ipcMain.on(IPC.recorderStarted, (event) => {
      if (!this.isFromRecorder(event)) return
      this.pendingStart?.resolve()
      this.pendingStart = null
    })
    ipcMain.on(IPC.recorderResult, (event, data: ArrayBuffer | Uint8Array, durationMs: number) => {
      if (!this.isFromRecorder(event)) return
      this.pendingStop?.resolve({ wav: Buffer.from(new Uint8Array(data)), durationMs })
      this.pendingStop = null
    })
    ipcMain.on(IPC.recorderError, (event, message: string) => {
      if (!this.isFromRecorder(event)) return
      const pending = this.pendingStart ?? this.pendingStop
      pending?.reject(new Error(message))
      this.pendingStart = null
      this.pendingStop = null
    })
    ipcMain.on(IPC.recorderLevel, (event, level: number) => {
      if (this.isFromRecorder(event)) onLevel(level)
    })
  }

  private isFromRecorder(event: IpcMainEvent): boolean {
    const window = this.getWindow()
    return window !== null && !window.isDestroyed() && event.sender === window.webContents
  }

  start(deviceId: string): Promise<void> {
    return this.request<void>(IPC.recorderStart, START_TIMEOUT_MS, (pending) => (this.pendingStart = pending), deviceId)
  }

  stop(): Promise<RecordedAudio> {
    return this.request<RecordedAudio>(IPC.recorderStop, STOP_TIMEOUT_MS, (pending) => (this.pendingStop = pending))
  }

  private request<T>(channel: string, timeoutMs: number, store: (pending: Pending<T> | null) => void, ...args: unknown[]): Promise<T> {
    const window = this.getWindow()
    if (!window || window.isDestroyed()) return Promise.reject(new Error('Recorder window is not ready'))
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        store(null)
        if (channel === IPC.recorderStart && !window.isDestroyed()) window.webContents.send(IPC.recorderStop)
        reject(new Error('Recorder did not respond'))
      }, timeoutMs)
      store({
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        }
      })
      window.webContents.send(channel, ...args)
    })
  }
}
