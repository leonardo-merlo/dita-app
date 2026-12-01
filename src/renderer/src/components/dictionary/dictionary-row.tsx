import { messageOf } from '@shared/text'
import { useState, type FormEvent, type JSX } from 'react'
import type { DictionaryEntry } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { useT } from '@renderer/i18n/preferences'

interface DictionaryRowProps {
  entry: DictionaryEntry
  onChanged: () => Promise<void>
  onError: (message: string) => void
}

export function DictionaryRow({ entry, onChanged, onError }: DictionaryRowProps): JSX.Element {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [phrase, setPhrase] = useState(entry.phrase)
  const [replacement, setReplacement] = useState(entry.replacement ?? '')
  const [rowError, setRowError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const startEditing = (): void => {
    setPhrase(entry.phrase)
    setReplacement(entry.replacement ?? '')
    setRowError(null)
    setEditing(true)
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.transcriptor.dictionary.update(entry.id, { phrase, replacement: replacement.trim() === '' ? null : replacement })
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
      await window.transcriptor.dictionary.remove(entry.id)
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
        data-testid="dictionary-row"
        aria-label={t.common.editItem(entry.phrase)}
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) setEditing(false)
        }}
        className="flex flex-col gap-1 border-b border-border px-5 py-3 last:border-b-0"
      >
        <div className="flex items-center gap-2">
          <Input autoFocus aria-label={t.personalization.editWord} value={phrase} maxLength={100} disabled={busy} onChange={(event) => setPhrase(event.target.value)} className="flex-1" />
          <Input
            aria-label={t.personalization.editReplacement}
            placeholder={t.common.optionalReplacement}
            value={replacement}
            maxLength={100}
            disabled={busy}
            onChange={(event) => setReplacement(event.target.value)}
            className="flex-1"
          />
          <Button type="submit" variant="primary" disabled={busy}>
            {t.common.save}
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
            {t.common.cancel}
          </Button>
        </div>
        {rowError && (
          <p role="alert" className="text-xs text-danger">
            {rowError}
          </p>
        )}
      </form>
    )
  }

  return (
    <div data-testid="dictionary-row" className="group flex items-center justify-between gap-4 border-b border-border px-5 py-3 transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <div className="min-w-0 text-sm">
        <span data-testid="dictionary-phrase-text">{entry.phrase}</span>
        {entry.replacement !== null && <span className="text-muted"> → {entry.replacement}</span>}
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
            <Button variant="ghost" aria-label={t.common.editItem(entry.phrase)} onClick={startEditing}>
              {t.common.edit}
            </Button>
            <Button variant="ghost" aria-label={t.common.deleteItem(entry.phrase)} onClick={() => setConfirmingDelete(true)}>
              ✕
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
