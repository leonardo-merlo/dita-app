import { useState, type FormEvent, type JSX } from 'react'
import { MAX_COACH_FOCUS, MAX_COACH_METHOD, MAX_COACH_NAME, type PersonalCoach, type PersonalCoachInput } from '@shared/coaches'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { useT } from '@renderer/i18n/preferences'

interface CoachFormProps {
  initial?: PersonalCoach
  busy: boolean
  error: string | null
  onSave: (input: PersonalCoachInput) => void
  onCancel: () => void
}

export function CoachForm({ initial, busy, error, onSave, onCancel }: CoachFormProps): JSX.Element {
  const t = useT()
  const [name, setName] = useState(initial?.name ?? '')
  const [focus, setFocus] = useState(initial?.focus ?? '')
  const [method, setMethod] = useState(initial?.method ?? '')

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSave({ name, focus, method })
  }

  return (
    <form
      onSubmit={submit}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && !busy) onCancel()
      }}
      className="flex flex-col gap-3 px-5 py-4 text-sm"
    >
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.coaches.name}</span>
        <Input data-testid="coach-form-name" autoFocus value={name} maxLength={MAX_COACH_NAME} disabled={busy} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.coaches.focus}</span>
        <Input
          data-testid="coach-form-focus"
          value={focus}
          maxLength={MAX_COACH_FOCUS}
          placeholder={t.coaches.focusPlaceholder}
          disabled={busy}
          onChange={(event) => setFocus(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.coaches.method}</span>
        <Textarea
          data-testid="coach-form-method"
          className="min-h-40"
          value={method}
          maxLength={MAX_COACH_METHOD}
          placeholder={t.coaches.methodPlaceholder}
          disabled={busy}
          onChange={(event) => setMethod(event.target.value)}
        />
      </label>
      <div className="flex items-center gap-2">
        <Button type="submit" variant="primary" data-testid="coach-form-save" disabled={busy || name.trim() === '' || method.trim() === ''}>
          {t.common.save}
        </Button>
        <Button disabled={busy} onClick={onCancel}>
          {t.common.cancel}
        </Button>
        {error && (
          <p role="alert" data-testid="coach-form-error" className="text-xs text-danger">
            {error}
          </p>
        )}
      </div>
    </form>
  )
}
