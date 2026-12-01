export type NavGroup = 'dictationGroup' | 'growthGroup'

const NAV_GROUPS: readonly NavGroup[] = ['dictationGroup', 'growthGroup']

const STORAGE_KEY = 'dita.sidebar.collapsedGroups'

function isNavGroup(value: unknown): value is NavGroup {
  return typeof value === 'string' && (NAV_GROUPS as readonly string[]).includes(value)
}

export function parseCollapsedGroups(raw: string | null): NavGroup[] {
  if (raw === null) return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const known = (parsed as unknown[]).filter(isNavGroup)
    return NAV_GROUPS.filter((group) => known.includes(group))
  } catch {
    return []
  }
}

export function toggleGroup(collapsed: readonly NavGroup[], group: NavGroup): NavGroup[] {
  return collapsed.includes(group) ? collapsed.filter((item) => item !== group) : NAV_GROUPS.filter((item) => item === group || collapsed.includes(item))
}

export function readCollapsedGroups(): NavGroup[] {
  try {
    return parseCollapsedGroups(window.localStorage.getItem(STORAGE_KEY))
  } catch {
    return []
  }
}

export function writeCollapsedGroups(collapsed: readonly NavGroup[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(collapsed))
  } catch {
    return
  }
}
