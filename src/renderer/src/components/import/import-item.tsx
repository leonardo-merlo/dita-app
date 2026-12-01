import type { JSX } from 'react'
import type { ImportItemStatus } from '@shared/types'
import { useT } from '@renderer/i18n/preferences'
import { cn } from '@renderer/lib/cn'

interface ImportItemProps {
  label: string
  detail: string | null
  status: ImportItemStatus
  reason: string | null
  checked: boolean
  onToggle: () => void
  testId: string
}

export function ImportItem({ label, detail, status, reason, checked, onToggle, testId }: ImportItemProps): JSX.Element {
  const t = useT()
  const disabled = status !== 'new'
  return (
    <label data-testid={testId} className={cn('flex items-start gap-3 border-b border-border px-4 py-2.5 text-sm last:border-b-0', disabled && 'text-muted')}>
      <input type="checkbox" className="mt-0.5 h-4 w-4 accent-accent" checked={!disabled && checked} disabled={disabled} onChange={onToggle} />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {detail && <span className="block truncate text-xs text-muted">{detail}</span>}
      </span>
      {status === 'exists' && <span className="shrink-0 text-xs">{t.importer.alreadyExists}</span>}
      {status === 'invalid' && <span className="shrink-0 text-xs text-danger">{reason}</span>}
    </label>
  )
}
