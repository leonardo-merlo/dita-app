import { describe, expect, it } from 'vitest'
import { CHUNK_MAX_MS, CHUNK_TARGET_MS, PAUSE_RMS, shouldCutChunk } from './chunk-cut'

describe('cutting a notetaker chunk', () => {
  it('waits while the chunk is shorter than the target', () => {
    expect(shouldCutChunk(CHUNK_TARGET_MS - 1, 0)).toBe(false)
  })

  it('cuts at a quiet block after the target', () => {
    expect(shouldCutChunk(CHUNK_TARGET_MS, PAUSE_RMS / 2)).toBe(true)
  })

  it('keeps going through speech until the maximum', () => {
    expect([shouldCutChunk(CHUNK_TARGET_MS + 1, 0.2), shouldCutChunk(CHUNK_MAX_MS, 0.2)]).toEqual([false, true])
  })
})
