import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AudioFiles } from './audio-files'

function createAudioFiles(): AudioFiles {
  return new AudioFiles(join(mkdtempSync(join(tmpdir(), 'transcriptor-audio-')), 'recordings'))
}

describe('audio files', () => {
  it('saves and reads back a recording', () => {
    const files = createAudioFiles()
    const path = files.save(7, Buffer.from('wav-bytes'))
    expect(files.read(path)?.toString()).toBe('wav-bytes')
  })

  it('names the file after the dictation id', () => {
    expect(createAudioFiles().save(7, Buffer.from('x'))).toMatch(/7\.wav$/)
  })

  it('returns null for a missing file', () => {
    expect(createAudioFiles().read('C:/does-not-exist.wav')).toBeNull()
  })
})

describe('audio files safety', () => {
  it('returns null for a file outside the recordings directory', () => {
    const outside = join(mkdtempSync(join(tmpdir(), 'transcriptor-outside-')), 'secret.txt')
    writeFileSync(outside, 'secret')
    expect(createAudioFiles().read(outside)).toBeNull()
  })

  it('does not remove a file outside the recordings directory', () => {
    const outside = join(mkdtempSync(join(tmpdir(), 'transcriptor-outside-')), 'keep.txt')
    writeFileSync(outside, 'keep')
    createAudioFiles().remove(outside)
    expect(existsSync(outside)).toBe(true)
  })

  it('throws when the id is not a non-negative integer', () => {
    expect(() => createAudioFiles().save(1.5, Buffer.from('x'))).toThrow()
  })
})
