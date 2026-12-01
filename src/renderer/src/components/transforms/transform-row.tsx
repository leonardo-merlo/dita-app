import { messageOf } from '@shared/text'
import { useState, type FormEvent, type JSX } from 'react'
import { shortcutLabel, type Transform } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { Textarea } from '@renderer/components/ui/textarea'
import { parseShortcut, shortcutOptions } from '@renderer/lib/shortcut-options'
import { useT } from '@renderer/i18n/preferences'
import { TransformTry } from './transform-try'

interface TransformRowProps {
  transform: Transform
  all: Transform[]
  refused: boolean
  onChanged: () => Promise<void>
  onError: (message: string) => void
}

export function TransformRow({ transform, all, refused, onChanged, onError }: TransformRowProps): JSX.Element {
  const t = useT()
  const [editing, setEditing] = useState(false)
  const [trying, setTrying] = useState(false)
  const [name, setName] = useState(transform.name)
  const [prompt, setPrompt] = useState(transform.prompt)
  const [shortcut, setShortcut] = useState(transform.shortcut === null ? '' : String(transform.shortcut))
  const [rowError, setRowError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)

  const startEditing = (): void => {
    setName(transform.name)
    setPrompt(transform.prompt)
    setShortcut(transform.shortcut === null ? '' : String(transform.shortcut))
    setRowError(null)
    setTrying(false)
    setEditing(true)
  }

  const save = async (): Promise<void> => {
    setBusy(true)
    try {
      await window.transcriptor.transforms.update(transform.id, { name, prompt, shortcut: parseShortcut(shortcut) })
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
      await window.transcriptor.transforms.remove(transform.id)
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
        data-testid="transform-row"
        aria-label={t.common.editItem(transform.name)}
        onSubmit={submit}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) setEditing(false)
        }}
        className="flex flex-col gap-2 border-b border-border px-5 py-3 last:border-b-0"
      >
        <Input autoFocus aria-label={t.transforms.editName} value={name} maxLength={60} disabled={busy} onChange={(event) => setName(event.target.value)} />
        <Textarea aria-label={t.transforms.editPrompt} value={prompt} maxLength={4000} disabled={busy} onChange={(event) => setPrompt(event.target.value)} />
        <div className="flex items-center gap-2">
          <NativeSelect label={t.transforms.editShortcut} value={shortcut} options={shortcutOptions(all, transform.id, t.transforms.none)} onValueChange={setShortcut} />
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
        <TransformTry prompt={prompt} />
      </form>
    )
  }

  return (
    <div data-testid="transform-row" className="flex flex-col border-b border-border px-5 py-3.5 transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 text-sm">
          <p className="font-medium">
            <span data-testid="transform-name">{transform.name}</span>
            {transform.shortcut !== null ? (
              <span data-testid="transform-shortcut" className="ml-2 rounded-md border border-border bg-background px-1.5 py-px font-mono text-[11px] text-muted">
                {shortcutLabel(transform.shortcut)}
              </span>
            ) : (
              <span data-testid="transform-no-shortcut" className="ml-2 rounded-md border border-border px-1.5 py-px text-[11px] font-normal text-muted">
                {t.transforms.noShortcut}
              </span>
            )}
          </p>
          {refused && (
            <p data-testid="transform-shortcut-refused" className="text-xs text-danger">
              {t.transforms.shortcutRefused}
            </p>
          )}
          <p className="line-clamp-2 whitespace-pre-wrap text-muted">{transform.prompt}</p>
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
              <Button variant="ghost" data-testid="transform-try-open" aria-label={t.transforms.tryItem(transform.name)} onClick={() => setTrying((open) => !open)}>
                {t.transforms.tryIt}
              </Button>
              <Button variant="ghost" aria-label={t.common.editItem(transform.name)} onClick={startEditing}>
                {t.common.edit}
              </Button>
              <Button variant="ghost" aria-label={t.common.deleteItem(transform.name)} onClick={() => setConfirmingDelete(true)}>
                ✕
              </Button>
            </>
          )}
        </div>
      </div>
      {trying && <TransformTry prompt={transform.prompt} />}
    </div>
  )
}
