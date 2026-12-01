import { describe, expect, it } from 'vitest'
import { formatChange, formatMinutes, formatNumber, formatPeak, formatRate, formatSaved } from './format-insights'

describe('numbers', () => {
  it('groups thousands', () => {
    expect(formatNumber(425533)).toBe('425,533')
  })

  it('shows small minute totals with one decimal', () => {
    expect([formatMinutes(0.23), formatMinutes(3704.9)]).toEqual(['0.2', '3,705'])
  })
})

describe('time saved', () => {
  it('shows hours and minutes', () => {
    expect(formatSaved(200)).toBe('3 h 20 min')
  })

  it('shows only minutes under an hour', () => {
    expect(formatSaved(45.4)).toBe('45 min')
  })
})

describe('filler changes', () => {
  it('shows a drop with a minus sign', () => {
    expect(formatChange(-12, '30d')).toBe('−12% vs previous 30 days')
  })

  it('shows a rise with a plus sign', () => {
    expect(formatChange(5, '7d')).toBe('+5% vs previous 7 days')
  })

  it('shows nothing without a comparison', () => {
    expect([formatChange(null, '30d'), formatChange(10, 'all')]).toEqual([null, null])
  })

  it('shows the rate per 100 words', () => {
    expect(formatRate(2.5)).toBe('2.5 per 100 words')
  })
})

describe('peak time', () => {
  it('names the weekday and hour', () => {
    expect(formatPeak({ weekday: 4, hour: 16 })).toBe('You dictate most on Fridays around 16:00')
  })

  it('pads early hours', () => {
    expect(formatPeak({ weekday: 0, hour: 9 })).toBe('You dictate most on Mondays around 09:00')
  })
})
