import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LocalWhisperInstaller, verifyChecksum } from './local-whisper-installer'

function tempDirectory(): string {
  return mkdtempSync(join(tmpdir(), 'transcriptor-installer-'))
}

describe('local whisper installation status', () => {
  it('reports not installed when files are missing', () => {
    expect(new LocalWhisperInstaller(tempDirectory()).status().installed).toBe(false)
  })

  it('finds the binary in a nested folder next to the model', () => {
    const directory = tempDirectory()
    mkdirSync(join(directory, 'bin', 'Release'), { recursive: true })
    writeFileSync(join(directory, 'bin', 'Release', 'whisper-cli.exe'), '')
    writeFileSync(join(directory, 'ggml-small.bin'), '')
    expect(new LocalWhisperInstaller(directory).paths()?.binaryPath).toBe(
      join(directory, 'bin', 'Release', 'whisper-cli.exe')
    )
  })
})

describe('checksum verification', () => {
  const content = 'known content'
  const expected = createHash('sha256').update(content).digest('hex')

  function fileWithContent(): string {
    const path = join(tempDirectory(), 'asset.bin')
    writeFileSync(path, content)
    return path
  }

  it('accepts a file whose sha256 matches', async () => {
    await expect(verifyChecksum(fileWithContent(), expected, 'asset.bin')).resolves.toBeUndefined()
  })

  it('throws when the sha256 does not match', async () => {
    await expect(verifyChecksum(fileWithContent(), 'a'.repeat(64), 'asset.bin')).rejects.toThrow(
      'Checksum mismatch for asset.bin'
    )
  })
})

describe('local whisper installation', () => {
  it('shares one in-flight install between concurrent callers', async () => {
    let downloads = 0
    let release: () => void = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const installer = new LocalWhisperInstaller(tempDirectory(), {
      downloadFile: async () => {
        downloads += 1
        await gate
        throw new Error('stop here')
      },
      extractZip: async () => {}
    })
    const first = installer.install()
    const second = installer.install()
    expect(installer.status().installing).toBe(true)
    release()
    const [a, b] = await Promise.all([first, second])
    expect(downloads).toBe(1)
    expect(a).toEqual(b)
    expect(a.error).toBe('stop here')
    expect(installer.status().installing).toBe(false)
  })

  it('does not treat a half-extracted folder as installed', async () => {
    const directory = tempDirectory()
    writeFileSync(join(directory, 'ggml-small.bin'), '')
    const installer = new LocalWhisperInstaller(directory, {
      downloadFile: async (_url, destination) => writeFileSync(destination, 'zip'),
      extractZip: async (_zip, extractDir) => {
        mkdirSync(extractDir, { recursive: true })
        writeFileSync(join(extractDir, 'readme.txt'), '')
      },
      verify: async () => {}
    })
    const status = await installer.install()
    expect(status.installed).toBe(false)
    expect(status.error).toContain('whisper-cli.exe')
    expect(existsSync(join(directory, 'bin.tmp'))).toBe(false)
    expect(existsSync(join(directory, 'whisper-bin-x64.zip.part'))).toBe(false)
  })
})
