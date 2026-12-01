import { useCallback, useState, type JSX } from 'react'
import type { PracticeSetInput, PracticeSetSummary } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { formatScore, practicedLabel, setSubtitle } from '@renderer/lib/format-practice'
import { Card, EmptyState, SectionLabel } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { ConfirmDelete } from './confirm-delete'
import { Section } from './section'
import { SetForm } from './set-form'
import { usePracticeData } from './use-practice-data'

interface SetRowProps {
  summary: PracticeSetSummary
  onOpen: () => void
  onEdit: () => void
  onDelete: () => void
}

function SetRow({ summary, onOpen, onEdit, onDelete }: SetRowProps): JSX.Element {
  const { t, language } = usePreferences()
  return (
    <div data-testid="practice-set-row" className="flex items-center justify-between gap-3 px-5 py-3 text-sm transition-colors hover:bg-surface-raised/40">
      <button type="button" data-testid="practice-set-open" className="flex min-w-0 flex-1 flex-col text-left" onClick={onOpen}>
        <span className="font-medium">{summary.set.name}</span>
        <span className="text-xs text-muted">
          {setSubtitle(summary.set, language)} · {practicedLabel(summary.practiced, summary.questionCount, language)}
        </span>
      </button>
      <span data-testid="practice-set-score" className="font-[family-name:var(--font-display)] text-xl font-semibold tabular-nums">
        {formatScore(summary.score)}
      </span>
      <Button variant="ghost" data-testid="practice-set-edit" aria-label={t.practice.editSet(summary.set.name)} onClick={onEdit}>
        {t.common.edit}
      </Button>
      <ConfirmDelete label={t.practice.deleteSet} testId="practice-set-delete" onConfirm={onDelete} />
    </div>
  )
}

export function SetList({ onOpen }: { onOpen: (setId: number) => void }): JSX.Element {
  const { t } = usePreferences()
  const fetchView = useCallback(() => window.transcriptor.practice.view(), [])
  const { data: view, error, run } = usePracticeData(fetchView)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const create = (input: PracticeSetInput): void => {
    void run(async () => {
      await window.transcriptor.practice.createSet(input)
      setCreating(false)
    })
  }

  const update = (id: number, input: PracticeSetInput): void => {
    void run(async () => {
      await window.transcriptor.practice.updateSet(id, input)
      setEditingId(null)
    })
  }

  return (
    <>
      <div>
        <Button variant="primary" data-testid="practice-new-set" disabled={creating} onClick={() => setCreating(true)}>
          + {t.practice.newSet}
        </Button>
      </div>
      {view && !view.hasApiKey && <p className="text-sm text-muted">{t.practice.needsKey}</p>}
      {error && (
        <div data-testid="practice-error">
          <ErrorBanner message={error} />
        </div>
      )}
      {creating && (
        <Section title={t.practice.newSet}>
          <SetForm onSave={create} onCancel={() => setCreating(false)} />
        </Section>
      )}
      {view && view.sets.length === 0 && !creating && (
        <div data-testid="practice-empty">
          <EmptyState>{t.practice.setsEmpty}</EmptyState>
        </div>
      )}
      {view && view.sets.length > 0 && (
        <section className="flex flex-col gap-2">
          <SectionLabel>{t.practice.sets}</SectionLabel>
          <div className="flex flex-col gap-3">
            {view.sets.map((summary) => (
              <Card key={summary.set.id} data-testid="practice-set-card" className="overflow-hidden">
                {editingId === summary.set.id ? (
                  <SetForm initial={summary.set} onSave={(input) => update(summary.set.id, input)} onCancel={() => setEditingId(null)} />
                ) : (
                  <SetRow
                    summary={summary}
                    onOpen={() => onOpen(summary.set.id)}
                    onEdit={() => setEditingId(summary.set.id)}
                    onDelete={() => void run(() => window.transcriptor.practice.deleteSet(summary.set.id))}
                  />
                )}
              </Card>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
