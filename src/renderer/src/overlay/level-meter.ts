export interface LevelMeter {
  current: number
  bars: number[]
  sinceShiftMs: number
}

const ATTACK_MS = 40
const RELEASE_MS = 140
const SHIFT_EVERY_MS = 45
const FULL_SCALE_RMS = 0.125

export function createLevelMeter(barCount: number): LevelMeter {
  return { current: 0, bars: Array<number>(barCount).fill(0), sinceShiftMs: 0 }
}

export function normalizeLevel(rms: number): number {
  if (!(rms > 0)) return 0
  return Math.min(1, Math.sqrt(rms / FULL_SCALE_RMS))
}

export function smoothLevel(previous: number, target: number, deltaMs: number): number {
  const timeConstant = target > previous ? ATTACK_MS : RELEASE_MS
  const blend = 1 - Math.exp(-Math.max(0, deltaMs) / timeConstant)
  return previous + (target - previous) * blend
}

export function stepLevelMeter(meter: LevelMeter, target: number, deltaMs: number): LevelMeter {
  const current = smoothLevel(meter.current, target, deltaMs)
  let sinceShiftMs = meter.sinceShiftMs + Math.max(0, deltaMs)
  const bars = [...meter.bars]
  while (sinceShiftMs >= SHIFT_EVERY_MS) {
    bars.shift()
    bars.push(current)
    sinceShiftMs -= SHIFT_EVERY_MS
  }
  bars[bars.length - 1] = current
  return { current, bars, sinceShiftMs }
}
