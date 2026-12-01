import { describe, expect, it } from 'vitest'
import { createLevelMeter, normalizeLevel, smoothLevel, stepLevelMeter } from './level-meter'

describe('level normalization', () => {
  it('returns zero for silence', () => {
    expect(normalizeLevel(0)).toBe(0)
  })

  it('lifts quiet speech so it stays visible', () => {
    expect(normalizeLevel(0.01)).toBeGreaterThan(0.25)
  })

  it('caps loud input at full scale', () => {
    expect(normalizeLevel(0.9)).toBe(1)
  })
})

describe('level smoothing', () => {
  it('moves part of the way toward the target in one frame', () => {
    const next = smoothLevel(0, 1, 16)
    expect(next > 0 && next < 1).toBe(true)
  })

  it('rises faster than it falls', () => {
    expect(smoothLevel(0, 1, 16)).toBeGreaterThan(1 - smoothLevel(1, 0, 16))
  })

  it('stays put when no time has passed', () => {
    expect(smoothLevel(0.4, 1, 0)).toBe(0.4)
  })
})

describe('level meter', () => {
  it('shows the smoothed level on the newest bar every frame', () => {
    const meter = stepLevelMeter(createLevelMeter(12), 1, 16)
    expect(meter.bars.at(-1)).toBe(meter.current)
  })

  it('keeps older bars still between shifts', () => {
    const meter = stepLevelMeter(createLevelMeter(12), 1, 16)
    expect(meter.bars.slice(0, -1).every((bar) => bar === 0)).toBe(true)
  })

  it('scrolls the history at a steady pace', () => {
    let meter = createLevelMeter(12)
    for (let frame = 0; frame < 10; frame++) meter = stepLevelMeter(meter, 1, 16)
    expect(meter.bars.filter((bar) => bar > 0)).toHaveLength(4)
  })

  it('keeps the same number of bars', () => {
    expect(stepLevelMeter(createLevelMeter(12), 1, 500).bars).toHaveLength(12)
  })
})
