import { describe, expect, it } from 'vitest'
import { formatHistoryDetail, formatHistoryLabel, formatImportResult } from './format-import-result'

describe('import result message', () => {
  it('uses singular words for one item', () => {
    expect(formatImportResult({ words: 1, snippets: 1, transforms: 0, style: false, history: 0 })).toBe('Imported 1 word and 1 snippet.')
  })

  it('uses plurals for other counts', () => {
    expect(formatImportResult({ words: 14, snippets: 0, transforms: 0, style: false, history: 0 })).toBe('Imported 14 words and 0 snippets.')
  })

  it('mentions the style when it was imported', () => {
    expect(formatImportResult({ words: 1, snippets: 2, transforms: 0, style: true, history: 0 })).toBe('Imported 1 word, 2 snippets and your style.')
  })

  it('mentions transforms without a style', () => {
    expect(formatImportResult({ words: 1, snippets: 2, transforms: 3, style: false, history: 0 })).toBe('Imported 1 word, 2 snippets and 3 transforms.')
  })

  it('mentions transforms when some were imported', () => {
    expect(formatImportResult({ words: 0, snippets: 0, transforms: 2, style: true, history: 0 })).toBe(
      'Imported 0 words, 0 snippets, 2 transforms and your style.'
    )
  })

  it('mentions imported dictations', () => {
    expect(formatImportResult({ words: 0, snippets: 0, transforms: 0, style: false, history: 2 })).toBe('Imported 0 words, 0 snippets and 2 dictations.')
  })
})

describe('history preview text', () => {
  const preview = { newCount: 1200, importedCount: 0, skippedCount: 3, firstAt: '2026-05-15T12:00:00.000Z', lastAt: '2026-11-10T12:00:00.000Z' }

  it('shows the date range and counts', () => {
    expect(formatHistoryDetail(preview)).toBe('May 2026 – Nov 2026 · 0 already imported · 3 skipped')
  })

  it('shows one month once', () => {
    expect(formatHistoryDetail({ ...preview, firstAt: '2026-11-02T12:00:00.000Z' })).toBe('Nov 2026 · 0 already imported · 3 skipped')
  })

  it('labels the number of dictations', () => {
    expect(formatHistoryLabel({ ...preview, newCount: 1 })).toBe('1 dictation')
  })
})
