import { useEffect, useState, type JSX } from 'react'
import { DEFAULT_TARGET_PERCENT, isValidTargetPercent, MAX_TARGET_PERCENT, MIN_TARGET_PERCENT } from '@shared/coach'
import { Input } from '@renderer/components/ui/input'
import { useT } from '@renderer/i18n/preferences'

interface TargetControlProps {
  value: number | null
  onChange: (targetPercent: number | null) => void
  testId: string
}

export function TargetControl({ value, onChange, testId }: TargetControlProps): JSX.Element {
  const t = useT()
  const [lastPercent, setLastPercent] = useState(value ?? DEFAULT_TARGET_PERCENT)
  const [epoch, setEpoch] = useState(0)

  useEffect(() => {
    if (value !== null) setLastPercent(value)
  }, [value])

  const commit = (raw: string): void => {
    const percent = Number(raw)
    if (!isValidTargetPercent(percent)) {
      setEpoch((current) => current + 1)
      return
    }
    setLastPercent(percent)
    if (percent !== value) onChange(percent)
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{t.coach.target}</span>
      <Input
        key={`${lastPercent}-${epoch}`}
        data-testid={`${testId}-percent`}
        aria-label={t.coach.targetPercent}
        type="number"
        min={MIN_TARGET_PERCENT}
        max={MAX_TARGET_PERCENT}
        defaultValue={lastPercent}
        disabled={value === null}
        onBlur={(event) => commit(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
        }}
        className="w-20"
      />
      <span>{t.coach.percentLower}</span>
      <label className="flex items-center gap-2 text-muted">
        <input
          type="checkbox"
          data-testid={`${testId}-none`}
          className="h-4 w-4 accent-accent"
          checked={value === null}
          onChange={(event) => onChange(event.target.checked ? null : lastPercent)}
        />
        {t.coach.noTarget}
      </label>
    </div>
  )
}
