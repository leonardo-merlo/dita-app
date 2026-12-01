import { messageOf } from '@shared/text'
import { useState, type FormEvent, type JSX } from 'react'
import type { Snippet } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { useT } from '@renderer/i18n/preferences'

interface SnippetRowProps {
  snippet: Snippet
  onChanged: () => Promise<void>
  onError: (message: string) => void
}

export function SnippetRow({ snippet, onChanged, onError }: SnippetRowProps): JSX.Element {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [trigger, setTrigger] = useState(snippet.trigger)
  const [expansion, setExpansion] = useState(snippet.expansion)
  const [rowError, setRowError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const startEditing = (): void => {
    setTrigger(snippet.trigger)
    setExpansion(snippet.expansion)
    setRowError(null)
    setEditing(true)
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.transcriptor.snippets.update(snippet.id, { trigger, expansion })
      setEditing(false)
      await onChanged()
    } catch (saveError) {
      setRowError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.transcriptor.snippets.remove(snippet.id)
      await onChanged()
    } catch (removeError) {
      onError(t.common.couldNotDelete(messageOf(removeError)))
      setConfirmingDelete(false)
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    void save()
  }

  if (editing) {
    return (
      <form
        data-testid="snippet-row"
        aria-label={t.common.editItem(snippet.trigger)}
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) setEditing(false)
        }}
        className="flex flex-col gap-2 border-b border-border px-5 py-3 last:border-b-0"
      >
        <Input autoFocus aria-label={t.personalization.editTrigger} value={trigger} maxLength={100} disabled={busy} onChange={(event) => setTrigger(event.target.value)} />
        <Textarea aria-label={t.personalization.editExpansion} value={expansion} maxLength={2000} disabled={busy} onChange={(event) => setExpansion(event.target.value)} />
        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" disabled={busy}>
            {t.common.save}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
            {t.common.cancel}
          </Button>
          {rowError && (
            <p role="alert" className="text-xs text-danger">
              {rowError}
            </p>
          )}
        </div>
      </form>
    )
  }

  return (
    <div data-testid="snippet-row" className="flex items-start justify-between gap-4 border-b border-border px-5 py-3 transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <div className="min-w-0 text-sm">
        <p data-testid="snippet-trigger-text" className="font-medium">
          {snippet.trigger}
        </p>
        <p className="line-clamp-2 whitespace-pre-wrap text-muted">{snippet.expansion}</p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {confirmingDelete ? (
          <>
            <span className="pr-1 text-xs text-muted">{t.common.deleteQuestion}</span>
            <Button variant="ghost" aria-label={t.common.confirmDelete} disabled={busy} onClick={() => void remove()}>
              {t.common.delete}
            </Button>
            <Button variant="ghost" aria-label={t.common.cancelDelete} onClick={() => setConfirmingDelete(false)}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" aria-label={t.common.editItem(snippet.trigger)} onClick={startEditing}>
              {t.common.edit}
            </Button>
            <Button variant="ghost" aria-label={t.common.deleteItem(snippet.trigger)} onClick={() => setConfirmingDelete(true)}>
              ✕
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
