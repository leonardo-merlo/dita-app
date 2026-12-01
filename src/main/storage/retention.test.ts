import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { AudioFiles } from './audio-files'
import { openDatabase } from './database'
import { HistoryStore } from './history-store'
import { purgeOldAudio } from './retention'

function setup(createdAt: string): { history: HistoryStore; id: number; path: string; audioFiles: AudioFiles } {
  const history = new HistoryStore(openDatabase(':memory:'))
  const audioFiles = new AudioFiles(mkdtempSync(join(tmpdir(), 'transcriptor-retention-')))
  const { id } = history.create({ createdAt, durationMs: 1000 })
  const path = audioFiles.save(id, Buffer.from('x'))
  history.update(id, { audioPath: path })
  return { history, id, path, audioFiles }
}

const NOW = new Date('2026-11-10T12:00:00.000Z')

describe('audio retention', () => {
  it('deletes audio older than the retention window', () => {
    const { history, id, path, audioFiles } = setup('2026-11-01T12:00:00.000Z')
    purgeOldAudio(history, audioFiles, 7, NOW)
    expect(existsSync(path)).toBe(false)
    expect(history.get(id)?.audioPath).toBeNull()
  })

  it('keeps recent audio', () => {
    const { history, path, audioFiles } = setup('2026-11-09T12:00:00.000Z')
    purgeOldAudio(history, audioFiles, 7, NOW)
    expect(existsSync(path)).toBe(true)
  })
})

describe('audio retention edge cases', () => {
  it('purges nothing when retentionDays is below 1', () => {
    const { history, id, path, audioFiles } = setup('2026-11-01T12:00:00.000Z')
    expect(purgeOldAudio(history, audioFiles, 0, NOW)).toBe(0)
    expect(existsSync(path)).toBe(true)
    expect(history.get(id)?.audioPath).toBe(path)
  })

  it('clears the audio path when the file is already gone', () => {
    const { history, id, path, audioFiles } = setup('2026-11-01T12:00:00.000Z')
    audioFiles.remove(path)
    purgeOldAudio(history, audioFiles, 7, NOW)
    expect(history.get(id)?.audioPath).toBeNull()
  })
})
