import { describe, expect, it } from 'vitest'
import type { HeatmapDay } from '@shared/types'
import { heatmapMonthLabels } from './heatmap-months'

function weeksFrom(year: number, month: number, day: number, weeks: number): HeatmapDay[] {
  return Array.from({ length: weeks * 7 }, (_, index) => {
    const date = new Date(year, month, day + index)
    const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
    return { date: iso, words: 0, level: 0, future: false }
  })
}

describe('heatmap month labels', () => {
  it('labels the first week of each month', () => {
    const labels = heatmapMonthLabels(weeksFrom(2026, 0, 5, 9))
    expect(labels).toEqual([
      { column: 0, label: 'Jan' },
      { column: 4, label: 'Feb' },
      { column: 8, label: 'Mar' }
    ])
  })

  it('drops the first label when the next month starts too soon', () => {
    const labels = heatmapMonthLabels(weeksFrom(2025, 10, 17, 4))
    expect(labels).toEqual([{ column: 2, label: 'Dec' }])
  })

  it('labels every month across the 53 weeks of the real heatmap', () => {
    expect(heatmapMonthLabels(weeksFrom(2025, 10, 10, 53)).map((item) => item.label)).toEqual([
      'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'
    ])
  })
})
