import { useState, type JSX } from 'react'
import { DEFAULT_TARGET_PERCENT } from '@shared/coach'
import type { FocusOption } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/cn'
import { formatFocusValue } from '@renderer/lib/format-coach'
import { usePreferences } from '@renderer/i18n/preferences'
import { TargetControl } from './target-control'

interface FocusPickerProps {
  options: FocusOption[]
  hasActiveFocus: boolean
  onStart: (optionIndex: number, targetPercent: number | null) => void
}

export function FocusPicker({ options, hasActiveFocus, onStart }: FocusPickerProps): JSX.Element {
  const { t, language } = usePreferences()
  const [selected, setSelected] = useState<number | null>(null)
  const [target, setTarget] = useState<number | null>(DEFAULT_TARGET_PERCENT)
  const [confirming, setConfirming] = useState(false)
  const start = (optionIndex: number): void => {
    setConfirming(false)
    onStart(optionIndex, target)
  }
  return (
    <div className="flex flex-col gap-3 px-5 py-4 text-sm">
      <div className="flex flex-col gap-2">
        {options.map((option, index) => (
          <button
            key={`${option.kind}-${option.expression ?? ''}`}
            type="button"
            data-testid="coach-focus-option"
            aria-pressed={selected === index}
            onClick={() => setSelected(index)}
            className={cn(
              'flex flex-col gap-0.5 rounded-xl border px-4 py-3 text-left transition-colors',
              selected === index ? 'border-accent bg-accent/10' : 'border-border hover:bg-surface-raised'
            )}
          >
            <span className="font-medium">{option.title}</span>
            <span className="text-muted">{option.why}</span>
            <span className="text-xs text-muted">
              {t.coach.now}: {formatFocusValue(option.kind, option.baseline, language)}
            </span>
          </button>
        ))}
      </div>
      {selected !== null && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TargetControl value={target} onChange={setTarget} testId="coach-target" />
          {!confirming && (
            <Button variant="primary" data-testid="coach-focus-start" onClick={() => (hasActiveFocus ? setConfirming(true) : start(selected))}>
              {hasActiveFocus ? t.coach.replaceFocus : t.coach.startFocus}
            </Button>
          )}
        </div>
      )}
      {selected !== null && confirming && (
        <div data-testid="coach-replace-confirmation" className="flex flex-wrap items-center justify-end gap-3">
          <span className="text-muted">{t.coach.replaceQuestion}</span>
          <Button variant="primary" data-testid="coach-replace-confirm" onClick={() => start(selected)}>
            {t.coach.replace}
          </Button>
          <Button variant="ghost" data-testid="coach-replace-cancel" onClick={() => setConfirming(false)}>
            {t.common.cancel}
          </Button>
        </div>
      )}
    </div>
  )
}
