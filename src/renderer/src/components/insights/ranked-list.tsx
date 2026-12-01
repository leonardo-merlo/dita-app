import type { JSX } from 'react'

export interface RankedItem {
  label: string
  count: number
}

export function RankedList({ items, testId, empty }: { items: RankedItem[]; testId: string; empty: string }): JSX.Element {
  if (items.length === 0) return <p className="px-5 py-3 text-sm text-muted">{empty}</p>
  return (
    <ul>
      {items.map((item) => (
        <li key={item.label} data-testid={testId} className="flex items-center justify-between gap-4 border-b border-border px-5 py-2.5 text-sm last:border-b-0">
          <span className="min-w-0 truncate">{item.label}</span>
          <span className="shrink-0 tabular-nums text-muted">{item.count}</span>
        </li>
      ))}
    </ul>
  )
}
