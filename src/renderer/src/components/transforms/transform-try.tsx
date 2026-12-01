import { messageOf } from '@shared/text'
import { useState, type JSX } from 'react'
import { Button } from '@renderer/components/ui/button'
import { Textarea } from '@renderer/components/ui/textarea'
import { useT } from '@renderer/i18n/preferences'

export function TransformTry({ prompt }: { prompt: string }): JSX.Element {
  const t = useT()
  const [text, setText] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const outcome = await window.transcriptor.transforms.try(prompt, text)
      if (outcome.ok) setResult(outcome.text)
      else setError(outcome.error)
    } catch (tryError) {
      setError(messageOf(tryError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-2 pt-2">
      <Textarea
        data-testid="transform-try-input"
        aria-label={t.transforms.textToTry}
        placeholder={t.transforms.tryPlaceholder}
        value={text}
        maxLength={10000}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="flex items-center gap-2">
        <Button data-testid="transform-try-run" disabled={busy || text.trim() === ''} onClick={() => void run()}>
          {busy ? t.transforms.running : t.transforms.run}
        </Button>
        {error && (
          <p role="alert" className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
      {result !== null && (
        <p data-testid="transform-try-result" aria-live="polite" className="whitespace-pre-wrap rounded-xl border border-accent/30 bg-accent/5 px-3 py-2 text-sm">
          {result}
        </p>
      )}
    </div>
  )
}
