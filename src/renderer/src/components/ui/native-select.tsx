import type { JSX } from 'react'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface NativeSelectProps {
  value: string
  options: SelectOption[]
  onValueChange: (value: string) => void
  label: string
  testId?: string
}

export function NativeSelect({ value, options, onValueChange, label, testId }: NativeSelectProps): JSX.Element {
  return (
    <select
      aria-label={label}
      data-testid={testId}
      value={value}
      onChange={(event) => onValueChange(event.target.value)}
      className="h-9 min-w-0 max-w-full truncate rounded-xl border border-border bg-surface px-2.5 text-sm text-foreground transition-colors hover:border-border-strong focus-visible:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30"
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled}>
          {option.label}
        </option>
      ))}
    </select>
  )
}
