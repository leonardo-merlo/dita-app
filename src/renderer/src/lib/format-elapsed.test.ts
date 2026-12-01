import { describe, expect, it } from 'vitest'
import { formatElapsed } from './format-elapsed'

describe('elapsed time formatting', () => {
  it('pads minutes and seconds', () => {
    expect(formatElapsed(12_000)).toBe('00:12')
  })

  it('rounds down to the whole second', () => {
    expect(formatElapsed(999)).toBe('00:00')
  })

  it('rolls seconds into minutes', () => {
    expect(formatElapsed(125_000)).toBe('02:05')
  })

  it('never shows negative time', () => {
    expect(formatElapsed(-500)).toBe('00:00')
  })
})
