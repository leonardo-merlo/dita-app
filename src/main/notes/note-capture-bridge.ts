import { ipcMain, type BrowserWindow, type IpcMainEvent } from 'electron'
import { IPC } from '@shared/ipc-channels'
import { isNoteSpeaker } from '@shared/notes'
import type { AudioChunk } from './chunk-pipeline'
import type { NoteCapture } from './notetaker-service'

// Asking for the screen source and the loopback device can take a few seconds on a slow machine.
const START_TIMEOUT_MS = 20_000
const STOP_TIMEOUT_MS = 10_000

interface Pending<T> {
  resolve: (value: T) => void
  reject: (error: Error) => void
}

/** Drives the notetaker capture that runs in the hidden recorder window, next to the dictation recorder. */
export class NoteCaptureBridge implements NoteCapture {
  private pendingStart: Pending<{ systemAudio: boolean }> | null = null
  private pendingStop: Pending<void> | null = null

  constructor(
    private readonly getWindow: () => BrowserWindow | null,
    private readonly getDeviceId: () => string,
    onChunk: (chunk: AudioChunk) => void,
    log: (error: unknown) => void
  ) {
    ipcMain.on(IPC.noteCaptureStarted, (event, systemAudio: unknown) => {
      if (!this.isFromRecorder(event)) return
      this.pendingStart?.resolve({ systemAudio: systemAudio === true })
      this.pendingStart = null
    })
    ipcMain.on(IPC.noteCaptureStopped, (event) => {
      if (!this.isFromRecorder(event)) return
      this.pendingStop?.resolve()
      this.pendingStop = null
    })
    ipcMain.on(IPC.noteCaptureError, (event, message: unknown) => {
      if (!this.isFromRecorder(event)) return
      const error = new Error(String(message))
      const pending = this.pendingStart ?? this.pendingStop
      if (pending) pending.reject(error)
      else log(error)
      this.pendingStart = null
      this.pendingStop = null
    })
    ipcMain.on(IPC.noteCaptureChunk, (event, speaker: unknown, startedMs: unknown, data: unknown, durationMs: unknown) => {
      if (!this.isFromRecorder(event)) return
      if (!isNoteSpeaker(speaker) || typeof startedMs !== 'number' || typeof durationMs !== 'number') return
      if (!(data instanceof ArrayBuffer) && !(data instanceof Uint8Array)) return
      onChunk({ speaker, startedMs, durationMs, wav: Buffer.from(data instanceof Uint8Array ? data : new Uint8Array(data)) })
    })
  }

  async start(): Promise<{ systemAudio: boolean }> {
    const window = this.readyWindow()
    // getDisplayMedia may ask for a user gesture, which a hidden window never gets; this runs a no-op as one.
    await window.webContents.executeJavaScript('0', true).catch(() => undefined)
    return this.request(window, IPC.noteCaptureStart, START_TIMEOUT_MS, (pending) => (this.pendingStart = pending), this.getDeviceId())
  }

  pause(): void {
    this.send(IPC.noteCapturePause)
  }

  resume(): void {
    this.send(IPC.noteCaptureResume)
  }

  stop(): Promise<void> {
    const window = this.getWindow()
    if (!window || window.isDestroyed()) return Promise.resolve()
    return this.request(window, IPC.noteCaptureStop, STOP_TIMEOUT_MS, (pending) => (this.pendingStop = pending))
  }

  private readyWindow(): BrowserWindow {
    const window = this.getWindow()
    if (!window || window.isDestroyed()) throw new Error('Recorder window is not ready')
    return window
  }

  private send(channel: string): void {
    const window = this.getWindow()
    if (window && !window.isDestroyed()) window.webContents.send(channel)
  }

  private isFromRecorder(event: IpcMainEvent): boolean {
    const window = this.getWindow()
    return window !== null && !window.isDestroyed() && event.sender === window.webContents
  }

  private request<T>(window: BrowserWindow, channel: string, timeoutMs: number, store: (pending: Pending<T> | null) => void, ...args: unknown[]): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        store(null)
        if (channel === IPC.noteCaptureStart && !window.isDestroyed()) window.webContents.send(IPC.noteCaptureStop)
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
