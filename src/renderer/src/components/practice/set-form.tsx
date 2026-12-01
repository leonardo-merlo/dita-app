import { useEffect, useState, type FormEvent, type JSX } from 'react'
import type { PersonalCoach } from '@shared/coaches'
import { isPracticeKind, isPracticeLanguage, MAX_CONTEXT, MAX_EVALUATOR_INSTRUCTIONS, MAX_SET_NAME, PRACTICE_KINDS, PRACTICE_LANGUAGES } from '@shared/practice'
import type { PracticeKind, PracticeLanguage, PracticeSet, PracticeSetInput } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { Textarea } from '@renderer/components/ui/textarea'
import { usePreferences } from '@renderer/i18n/preferences'
import { PRACTICE_LABELS } from '@renderer/lib/format-practice'

interface SetFormProps {
  initial?: PracticeSet
  onSave: (input: PracticeSetInput) => void
  onCancel: () => void
}

export function SetForm({ initial, onSave, onCancel }: SetFormProps): JSX.Element {
  const { t, language: uiLanguage } = usePreferences()
  const labels = PRACTICE_LABELS[uiLanguage]
  const [name, setName] = useState(initial?.name ?? '')
  const [kind, setKind] = useState<PracticeKind>(initial?.kind ?? 'interview')
  const [language, setLanguage] = useState<PracticeLanguage>(initial?.language ?? 'pt')
  const [context, setContext] = useState(initial?.context ?? '')
  const [evaluatorInstructions, setEvaluatorInstructions] = useState(initial?.evaluatorInstructions ?? '')
  const [coachIds, setCoachIds] = useState<number[]>(initial?.coachIds ?? [])
  const [coaches, setCoaches] = useState<PersonalCoach[]>([])

  useEffect(() => {
    let active = true
    window.transcriptor.personalCoaches.list().then(
      (list) => {
        if (active) setCoaches(list)
      },
      () => {
        if (active) setCoaches([])
      }
    )
    return () => {
      active = false
    }
  }, [])

  const toggleCoach = (coachId: number): void => {
    setCoachIds((current) => (current.includes(coachId) ? current.filter((id) => id !== coachId) : [...current, coachId]))
  }

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSave({ name, kind, language, context, evaluatorInstructions, coachIds })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-4 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.practice.name}</span>
        <Input data-testid="practice-set-name" value={name} maxLength={MAX_SET_NAME} onChange={(event) => setName(event.target.value)} />
      </label>
      <div className="flex gap-3">
        <NativeSelect
          label={t.practice.kind}
          testId="practice-set-kind"
          value={kind}
          options={PRACTICE_KINDS.map((value) => ({ value, label: labels.kinds[value] }))}
          onValueChange={(value) => {
            if (isPracticeKind(value)) setKind(value)
          }}
        />
        <NativeSelect
          label={t.practice.language}
          testId="practice-set-language"
          value={language}
          options={PRACTICE_LANGUAGES.map((value) => ({ value, label: labels.languages[value] }))}
          onValueChange={(value) => {
            if (isPracticeLanguage(value)) setLanguage(value)
          }}
        />
      </div>
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.practice.context}</span>
        <Textarea
          data-testid="practice-set-context"
          value={context}
          maxLength={MAX_CONTEXT}
          placeholder={t.practice.contextPlaceholder}
          onChange={(event) => setContext(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.practice.evaluatorInstructions}</span>
        <Textarea
          data-testid="practice-set-evaluator"
          value={evaluatorInstructions}
          maxLength={MAX_EVALUATOR_INSTRUCTIONS}
          onChange={(event) => setEvaluatorInstructions(event.target.value)}
        />
      </label>
      <fieldset className="flex flex-col gap-1">
        <legend className="pb-1 text-muted">{t.practice.coaches}</legend>
        {coaches.length === 0 && <p className="text-xs text-muted">{t.practice.noCoaches}</p>}
        {coaches.map((coach) => (
          <label key={coach.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              data-testid="practice-set-coach"
              className="h-4 w-4 accent-accent"
              checked={coachIds.includes(coach.id)}
              onChange={() => toggleCoach(coach.id)}
            />
            <span>{coach.name}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" data-testid="practice-set-save">
          {t.common.save}
        </Button>
        <Button onClick={onCancel}>{t.common.cancel}</Button>
      </div>
    </form>
  )
}
