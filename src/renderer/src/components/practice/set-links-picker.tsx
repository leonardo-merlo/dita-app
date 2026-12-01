import { useEffect, useState, type FormEvent, type JSX } from 'react'
import type { PersonalCoach } from '@shared/coaches'
import type { PracticeDocument } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { usePreferences } from '@renderer/i18n/preferences'

export interface SetLinksSelection {
  documents: PracticeDocument[]
  documentIds: number[]
  coachIds: number[]
}

interface SetLinksPickerProps {
  documentIds: number[]
  coachIds: number[]
  onSave: (selection: SetLinksSelection) => void
  onCancel: () => void
}

interface Choice {
  id: number
  name: string
}

interface ChoiceListProps {
  legend: string
  emptyText: string
  choices: Choice[]
  selected: number[]
  testId: string
  onToggle: (id: number) => void
}

function toggleId(ids: readonly number[], id: number): number[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
}

function ChoiceList({ legend, emptyText, choices, selected, testId, onToggle }: ChoiceListProps): JSX.Element {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="pb-1 text-muted">{legend}</legend>
      {choices.length === 0 && <p className="text-xs text-muted">{emptyText}</p>}
      {choices.map((choice) => (
        <label key={choice.id} className="flex items-center gap-2">
          <input type="checkbox" data-testid={testId} className="h-4 w-4 accent-accent" checked={selected.includes(choice.id)} onChange={() => onToggle(choice.id)} />
          <span>{choice.name}</span>
        </label>
      ))}
    </fieldset>
  )
}

export function SetLinksPicker({ documentIds, coachIds, onSave, onCancel }: SetLinksPickerProps): JSX.Element {
  const { t } = usePreferences()
  const [documents, setDocuments] = useState<PracticeDocument[]>([])
  const [coaches, setCoaches] = useState<PersonalCoach[]>([])
  const [selectedDocuments, setSelectedDocuments] = useState<number[]>(documentIds)
  const [selectedCoaches, setSelectedCoaches] = useState<number[]>(coachIds)

  useEffect(() => {
    let active = true
    window.transcriptor.practice.listDocuments().then(
      (list) => {
        if (active) setDocuments(list)
      },
      () => {
        if (active) setDocuments([])
      }
    )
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

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSave({ documents, documentIds: selectedDocuments, coachIds: selectedCoaches })
  }

  return (
    <form data-testid="practice-set-links" onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-5 py-4 text-sm">
      <ChoiceList
        legend={t.practice.documents}
        emptyText={t.practice.noDocuments}
        choices={documents}
        selected={selectedDocuments}
        testId="practice-set-links-document"
        onToggle={(id) => setSelectedDocuments((current) => toggleId(current, id))}
      />
      <ChoiceList
        legend={t.practice.coaches}
        emptyText={t.practice.noCoaches}
        choices={coaches}
        selected={selectedCoaches}
        testId="practice-set-links-coach"
        onToggle={(id) => setSelectedCoaches((current) => toggleId(current, id))}
      />
      <div className="flex gap-2">
        <Button type="submit" variant="primary" data-testid="practice-set-links-save">
          {t.common.save}
        </Button>
        <Button data-testid="practice-set-links-cancel" onClick={onCancel}>
          {t.common.cancel}
        </Button>
      </div>
    </form>
  )
}
