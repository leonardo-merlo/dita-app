import { createHash } from 'node:crypto'
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync
} from 'node:fs'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import type { LocalWhisperStatus } from '@shared/types'
import { messageOf } from '@shared/text'
import { runProcess, type LocalWhisperPaths } from './local-whisper-transcriber'

const WHISPER_RELEASE_TAG = 'b5454'
const BINARY_ZIP_NAME = 'whisper-bin-x64.zip'
const BINARY_ZIP_URL = `https://github.com/ggml-org/whisper.cpp/releases/download/${WHISPER_RELEASE_TAG}/${BINARY_ZIP_NAME}`
const BINARY_ZIP_SHA256 = '6ba69e3482d7826214f90a6a9c84ca07782aec1e1d0c6a7c30c994fd5d816ccb'

const MODEL_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1'
const MODEL_URL = `https://huggingface.co/ggerganov/whisper.cpp/resolve/${MODEL_REVISION}/ggml-small.bin`
const MODEL_SHA256 = '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b'

const MODEL_FILE = 'ggml-small.bin'
const BINARY_FILE = 'whisper-cli.exe'
const BINARY_DIRECTORY = 'bin'
const EXTRACT_DIRECTORY = 'bin.tmp'

const ZIP_DOWNLOAD_TIMEOUT_MS = 2 * 60_000
const MODEL_DOWNLOAD_TIMEOUT_MS = 10 * 60_000

export type DownloadFile = (url: string, destination: string, timeoutMs: number) => Promise<void>
export type ExtractZip = (zipPath: string, extractDirectory: string) => Promise<void>
export type VerifyFile = (path: string, expectedSha256: string, name: string) => Promise<void>

export const downloadFile: DownloadFile = async (url, destination, timeoutMs) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) })
  if (!response.ok || !response.body) throw new Error(`Download failed (${response.status}): ${url}`)
  await pipeline(Readable.fromWeb(response.body as unknown as NodeReadableStream), createWriteStream(destination))
}

export const extractZip: ExtractZip = async (zipPath, extractDirectory) => {
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
  await runProcess(tar, ['-xf', zipPath, '-C', extractDirectory])
}

export async function verifyChecksum(path: string, expectedSha256: string, name: string): Promise<void> {
  const hash = createHash('sha256')
  await pipeline(createReadStream(path), hash)
  if (hash.digest('hex') !== expectedSha256.toLowerCase()) throw new Error(`Checksum mismatch for ${name}`)
}

function findFile(directory: string, name: string): string | null {
  if (!existsSync(directory)) return null
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      const found = findFile(fullPath, name)
      if (found) return found
    } else if (entry.name === name) {
      return fullPath
    }
  }
  return null
}

export class LocalWhisperInstaller {
  private inFlight: Promise<LocalWhisperStatus> | null = null
  private lastError: string | null = null

  constructor(
    private readonly directory: string,
    private readonly deps: { downloadFile?: DownloadFile; extractZip?: ExtractZip; verify?: VerifyFile } = {}
  ) {}

  paths(): LocalWhisperPaths | null {
    const binaryPath = findFile(join(this.directory, BINARY_DIRECTORY), BINARY_FILE)
    const modelPath = join(this.directory, MODEL_FILE)
    return binaryPath && existsSync(modelPath) ? { binaryPath, modelPath } : null
  }

  status(): LocalWhisperStatus {
    return { installed: this.paths() !== null, installing: this.inFlight !== null, error: this.lastError }
  }

  install(): Promise<LocalWhisperStatus> {
    if (this.inFlight) return this.inFlight
    this.lastError = null
    const run = this.run().finally(() => {
      this.inFlight = null
    })
    this.inFlight = run
    return run
  }

  private async run(): Promise<LocalWhisperStatus> {
    try {
      mkdirSync(this.directory, { recursive: true })
      if (!findFile(join(this.directory, BINARY_DIRECTORY), BINARY_FILE)) await this.installBinary()
      if (!existsSync(join(this.directory, MODEL_FILE))) await this.installModel()
    } catch (error) {
      this.lastError = messageOf(error)
    }
    return this.status()
  }

  private async installBinary(): Promise<void> {
    const download = this.deps.downloadFile ?? downloadFile
    const extract = this.deps.extractZip ?? extractZip
    const verify = this.deps.verify ?? verifyChecksum
    const partPath = join(this.directory, `${BINARY_ZIP_NAME}.part`)
    const extractDirectory = join(this.directory, EXTRACT_DIRECTORY)
    const binaryDirectory = join(this.directory, BINARY_DIRECTORY)
    try {
      await download(BINARY_ZIP_URL, partPath, ZIP_DOWNLOAD_TIMEOUT_MS)
      await verify(partPath, BINARY_ZIP_SHA256, BINARY_ZIP_NAME)
      rmSync(extractDirectory, { recursive: true, force: true })
      mkdirSync(extractDirectory, { recursive: true })
      await extract(partPath, extractDirectory)
      if (!findFile(extractDirectory, BINARY_FILE)) throw new Error(`${BINARY_FILE} not found in ${BINARY_ZIP_NAME}`)
      rmSync(binaryDirectory, { recursive: true, force: true })
      renameSync(extractDirectory, binaryDirectory)
    } finally {
      rmSync(partPath, { force: true })
      rmSync(extractDirectory, { recursive: true, force: true })
    }
  }

  private async installModel(): Promise<void> {
    const download = this.deps.downloadFile ?? downloadFile
    const verify = this.deps.verify ?? verifyChecksum
    const modelPath = join(this.directory, MODEL_FILE)
    const partPath = `${modelPath}.part`
    try {
      await download(MODEL_URL, partPath, MODEL_DOWNLOAD_TIMEOUT_MS)
      await verify(partPath, MODEL_SHA256, MODEL_FILE)
      renameSync(partPath, modelPath)
    } finally {
      rmSync(partPath, { force: true })
    }
  }
}
