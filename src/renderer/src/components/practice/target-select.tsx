import type { JSX } from 'react'
import { isTargetSeconds, TARGET_SECONDS } from '@shared/practice'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { usePreferences } from '@renderer/i18n/preferences'
import { targetLabel } from '@renderer/lib/format-practice'

const NO_TARGET = 'none'

interface TargetSelectProps {
  value: number | null
  testId: string
  onChange: (value: number | null) => void
}

export function TargetSelect({ value, testId, onChange }: TargetSelectProps): JSX.Element {
  const { t, language } = usePreferences()
  const options = [
    { value: NO_TARGET, label: targetLabel(null, language) },
    ...TARGET_SECONDS.map((seconds) => ({ value: String(seconds), label: targetLabel(seconds, language) }))
  ]
  return (
    <NativeSelect
      label={t.practice.targetTime}
      testId={testId}
      value={value === null ? NO_TARGET : String(value)}
      options={options}
      onValueChange={(next) => {
        const seconds = Number(next)
        onChange(isTargetSeconds(seconds) ? seconds : null)
      }}
    />
  )
}
