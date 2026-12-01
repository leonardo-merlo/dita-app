import { encodeWav } from '@shared/wav'
import type { AudioFiles } from './storage/audio-files'
import type { HistoryStore } from './storage/history-store'

/** Only used when TRANSCRIPTOR_E2E_SEED=1: inserts one failed dictation so E2E tests can retry it. */
export function seedFailedDictation(history: HistoryStore, audioFiles: AudioFiles, now: Date): void {
  if (history.list('').length > 0) return
  const { id } = history.create({ createdAt: now.toISOString(), durationMs: 14_000 })
  const wav = Buffer.from(encodeWav(new Float32Array(16_000), 16_000))
  history.update(id, { audioPath: audioFiles.save(id, wav), status: 'failed', error: 'Seeded failure' })
}
