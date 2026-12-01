import { describe, expect, it } from 'vitest'
import type { Transform } from '@shared/types'
import { parseShortcut, shortcutOptions } from './shortcut-options'

function transform(id: number, name: string, shortcut: number | null): Transform {
  return { id, name, prompt: 'p', shortcut, source: 'manual', createdAt: '', updatedAt: '' }
}

describe('shortcut options', () => {
  it('starts with None and lists Ctrl+Alt+1 to 9', () => {
    const options = shortcutOptions([], null)
    expect([options.length, options[0], options[9]]).toEqual([10, { value: '', label: 'None' }, { value: '9', label: 'Ctrl+Alt+9', disabled: false }])
  })

  it('marks numbers used by another transform as taken', () => {
    expect(shortcutOptions([transform(1, 'Polish', 1)], null)[1]).toEqual({ value: '1', label: 'Ctrl+Alt+1 — Polish', disabled: true })
  })

  it('keeps the edited transform’s own number available', () => {
    expect(shortcutOptions([transform(1, 'Polish', 1)], 1)[1]).toEqual({ value: '1', label: 'Ctrl+Alt+1', disabled: false })
  })
})

describe('parsing the chosen shortcut', () => {
  it.each([
    ['', null],
    ['3', 3],
    ['abc', null]
  ])('parses %j as %j', (value, expected) => {
    expect(parseShortcut(value)).toBe(expected)
  })
})
