import { useCallback, useEffect, useState, type JSX } from 'react'
import type { PersonalCoach, PersonalCoachInput } from '@shared/coaches'
import { messageOf } from '@shared/text'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Card, EmptyState } from '@renderer/components/ui/card'
import { useT } from '@renderer/i18n/preferences'
import { CoachForm } from './coach-form'

type Editing = { kind: 'none' } | { kind: 'new' } | { kind: 'edit'; id: number }

interface CoachRowProps {
  coach: PersonalCoach
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}

function CoachRow({ coach, onOpen, onEdit, onDelete }: CoachRowProps): JSX.Element {
  const t = useT()
  const [confirming, setConfirming] = useState(false)
  return (
    <div data-testid="coach-row" className="flex items-start justify-between gap-4 border-b border-border px-5 py-3.5 last:border-b-0 hover:bg-surface-raised/40">
      <button type="button" className="min-w-0 flex-1 text-left text-sm" aria-label={t.coaches.openCoach(coach.name)} onClick={onOpen}>
        <p data-testid="coach-name" className="font-medium">
          {coach.name}
        </p>
        {coach.focus !== '' && (
          <p data-testid="coach-focus" className="text-muted">
            {coach.focus}
          </p>
        )}
      </button>
      <div className="flex shrink-0 items-center gap-1">
        {confirming ? (
          <>
            <span className="pr-1 text-xs text-muted">{t.common.deleteQuestion}</span>
            <Button variant="ghost" data-testid="coach-delete-confirm" aria-label={t.common.confirmDelete} onClick={onDelete}>
              {t.common.delete}
            </Button>
            <Button variant="ghost" aria-label={t.common.cancelDelete} onClick={() => setConfirming(false)}>
              {t.common.cancel}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" data-testid="coach-open" onClick={onOpen}>
              {t.coaches.open}
            </Button>
            <Button variant="ghost" data-testid="coach-edit" aria-label={t.common.editItem(coach.name)} onClick={onEdit}>
              {t.common.edit}
            </Button>
            <Button variant="ghost" data-testid="coach-delete" aria-label={t.common.deleteItem(coach.name)} onClick={() => setConfirming(true)}>
              ✕
            </Button>
          </>
        )}
      </div>
    </div>
  )
}

export function CoachList({ onOpen }: { onOpen: (id: number) => void }): JSX.Element {
  const t = useT()
  const [coaches, setCoaches] = useState<PersonalCoach[] | null>(null)
  const [editing, setEditing] = useState<Editing>({ kind: 'none' })
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setCoaches(await window.transcriptor.personalCoaches.list())
      setError(null)
    } catch (listError) {
      setError(messageOf(listError))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const startEditing = (next: Editing): void => {
    setFormError(null)
    setEditing(next)
  }

  const save = async (input: PersonalCoachInput): Promise<void> => {
    setBusy(true)
    setFormError(null)
    try {
      if (editing.kind === 'edit') await window.transcriptor.personalCoaches.update(editing.id, input)
      else await window.transcriptor.personalCoaches.create(input)
      setEditing({ kind: 'none' })
      await refresh()
    } catch (saveError) {
      setFormError(messageOf(saveError))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (id: number): Promise<void> => {
    try {
      await window.transcriptor.personalCoaches.remove(id)
      await refresh()
    } catch (removeError) {
      setError(t.common.couldNotDelete(messageOf(removeError)))
    }
  }

  const form = (initial?: PersonalCoach): JSX.Element => (
    <CoachForm
      initial={initial}
      busy={busy}
      error={formError}
      onSave={(input) => void save(input)}
      onCancel={() => setEditing({ kind: 'none' })}
    />
  )

  return (
    <>
      <div>
        <Button variant="primary" data-testid="coaches-new" disabled={editing.kind === 'new'} onClick={() => startEditing({ kind: 'new' })}>
          {t.coaches.newCoach}
        </Button>
      </div>
      {error && <ErrorBanner message={error} />}
      {editing.kind === 'new' && <Card>{form()}</Card>}
      {coaches !== null && coaches.length === 0 && editing.kind !== 'new' && <EmptyState>{t.coaches.empty}</EmptyState>}
      {coaches !== null && coaches.length > 0 && (
        <Card className="overflow-hidden">
          {coaches.map((coach) =>
            editing.kind === 'edit' && editing.id === coach.id ? (
              <div key={coach.id} data-testid="coach-row" className="border-b border-border last:border-b-0">
                {form(coach)}
              </div>
            ) : (
              <CoachRow
                key={coach.id}
                coach={coach}
                onOpen={() => onOpen(coach.id)}
                onEdit={() => startEditing({ kind: 'edit', id: coach.id })}
                onDelete={() => void remove(coach.id)}
              />
            )
          )}
        </Card>
      )}
    </>
  )
}
