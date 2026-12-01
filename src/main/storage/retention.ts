import type { AudioFiles } from './audio-files'
import type { HistoryStore } from './history-store'

const DAY_MS = 86_400_000

export function purgeOldAudio(history: HistoryStore, audioFiles: AudioFiles, retentionDays: number, now: Date): number {
  if (!Number.isFinite(retentionDays) || retentionDays < 1) return 0
  const cutoff = new Date(now.getTime() - retentionDays * DAY_MS).toISOString()
  const expired = history.listWithAudioBefore(cutoff)
  let purged = 0
  for (const record of expired) {
    try {
      if (record.audioPath) audioFiles.remove(record.audioPath)
      history.update(record.id, { audioPath: null })
      purged += 1
    } catch {
      continue
    }
  }
  return purged
}
