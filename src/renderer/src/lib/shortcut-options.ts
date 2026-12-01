import { TRANSFORM_SHORTCUTS, shortcutLabel, type Transform } from '@shared/types'
import type { SelectOption } from '@renderer/components/ui/native-select'

export function shortcutOptions(transforms: Transform[], editingId: number | null, noneLabel = 'None'): SelectOption[] {
  const owners = new Map<number, string>()
  for (const transform of transforms) {
    if (transform.shortcut !== null && transform.id !== editingId) owners.set(transform.shortcut, transform.name)
  }
  return [
    { value: '', label: noneLabel },
    ...TRANSFORM_SHORTCUTS.map((shortcut) => {
      const owner = owners.get(shortcut)
      return {
        value: String(shortcut),
        label: owner === undefined ? shortcutLabel(shortcut) : `${shortcutLabel(shortcut)} — ${owner}`,
        disabled: owner !== undefined
      }
    })
  ]
}

export function parseShortcut(value: string): number | null {
  const shortcut = Number(value)
  return value !== '' && Number.isInteger(shortcut) ? shortcut : null
}
