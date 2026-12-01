import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { OptionalTranscriber, TranscribeOptions, TranscriptionResult } from './transcriber'

export interface LocalWhisperPaths {
  binaryPath: string
  modelPath: string
}

const MIN_TIMEOUT_MS = 60_000
const MAX_TIMEOUT_MS = 15 * 60_000

export type RunProcess = (command: string, args: string[], timeoutMs?: number) => Promise<string>

export function localTimeoutMs(durationMs: number): number {
  return Math.min(MAX_TIMEOUT_MS, Math.max(MIN_TIMEOUT_MS, durationMs * 3))
}

export const runProcess: RunProcess = (command, args, timeoutMs = MAX_TIMEOUT_MS) =>
  new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      { windowsHide: true, maxBuffer: 10 * 1024 * 1024, timeout: timeoutMs },
      (error, stdout, stderr) => {
        if (error?.killed) reject(new Error('Local transcription timed out'))
        else if (error) reject(new Error(`${command} failed: ${stderr || error.message}`))
        else resolve(stdout)
      }
    )
  })

export function buildWhisperArgs(paths: LocalWhisperPaths, wavPath: string, language: string, prompt?: string): string[] {
  const args = ['-m', paths.modelPath, '-f', wavPath, '-l', language, '-nt', '-np']
  return prompt ? [...args, '--prompt', prompt] : args
}

export function parseWhisperOutput(stdout: string): string {
  return stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ')
}

export class LocalWhisperTranscriber implements OptionalTranscriber {
  constructor(
    private readonly options: {
      getPaths: () => LocalWhisperPaths | null
      tempDir: string
      runProcess?: RunProcess
    }
  ) {}

  isAvailable(): boolean {
    return this.options.getPaths() !== null
  }

  async transcribe(wav: Buffer, { language, durationMs, prompt }: TranscribeOptions): Promise<TranscriptionResult> {
    const paths = this.options.getPaths()
    if (!paths) throw new Error('Local Whisper is not installed')

    const wavPath = join(this.options.tempDir, `transcriptor-local-${randomUUID()}.wav`)
    await writeFile(wavPath, wav)
    try {
      const run = this.options.runProcess ?? runProcess
      const stdout = await run(paths.binaryPath, buildWhisperArgs(paths, wavPath, language, prompt), localTimeoutMs(durationMs))
      return { text: parseWhisperOutput(stdout), engine: 'local' }
    } finally {
      await rm(wavPath, { force: true })
    }
  }
}
