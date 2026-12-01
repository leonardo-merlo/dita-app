import { describe, expect, it } from 'vitest'
import { formatDuration } from './format-duration'

describe('duration formatting', () => {
  it('formats seconds with a zero minute', () => {
    expect(formatDuration(14_000)).toBe('0:14')
  })

  it('formats minutes and pads seconds', () => {
    expect(formatDuration(65_000)).toBe('1:05')
  })
})
