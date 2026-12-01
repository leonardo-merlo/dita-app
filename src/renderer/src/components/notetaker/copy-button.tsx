import { messageOf } from '@shared/text'
import { useEffect, useRef, useState, type JSX } from 'react'
import { Button } from '@renderer/components/ui/button'
import { useT } from '@renderer/i18n/preferences'

interface CopyButtonProps {
  text: () => string
  label: string
  testId: string
  onError: (message: string) => void
}

export function CopyButton({ text, label, testId, onError }: CopyButtonProps): JSX.Element {
  const t = useT()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    []
  )

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(text())
      setCopied(true)
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setCopied(false), 1500)
    } catch (copyError) {
      onError(t.common.couldNotCopy(messageOf(copyError)))
    }
  }

  return (
    <Button variant="ghost" aria-label={label} data-testid={testId} onClick={() => void copy()}>
      {copied ? t.common.copied : t.common.copy}
    </Button>
  )
}
