import { useState, type JSX } from 'react'
import { Button } from '@renderer/components/ui/button'
import { useT } from '@renderer/i18n/preferences'

export function ConfirmDelete({ label, testId, onConfirm }: { label: string; testId: string; onConfirm: () => void }): JSX.Element {
  const t = useT()
  const [confirming, setConfirming] = useState(false)
  if (confirming) {
    return (
      <div className="flex gap-1">
        <Button variant="ghost" data-testid={`${testId}-confirm`} onClick={onConfirm}>
          {t.common.delete}
        </Button>
        <Button variant="ghost" onClick={() => setConfirming(false)}>
          {t.common.cancel}
        </Button>
      </div>
    )
  }
  return (
    <Button variant="ghost" data-testid={testId} aria-label={label} onClick={() => setConfirming(true)}>
      {t.common.delete}
    </Button>
  )
}
