// A chunk is cut at the first quiet block after this length, so words are rarely split between two chunks.
export const CHUNK_TARGET_MS = 5_000
// Continuous speech still gets cut here, to keep the transcript near real time.
export const CHUNK_MAX_MS = 8_000
export const PAUSE_RMS = 0.01

export function shouldCutChunk(bufferedMs: number, lastBlockRms: number): boolean {
  if (bufferedMs >= CHUNK_MAX_MS) return true
  return bufferedMs >= CHUNK_TARGET_MS && lastBlockRms < PAUSE_RMS
}
