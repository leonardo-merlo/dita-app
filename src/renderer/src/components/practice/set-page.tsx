import { Fragment, useCallback, useState, type FormEvent, type JSX } from 'react'
import { documentLinkUpdates, MAX_QUESTION } from '@shared/practice'
import type { PracticeCoachRef, PracticeDocumentRef, PracticeQuestionSummary } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { documentsLine, formatScore, practicedLabel, PRACTICE_LABELS, setSubtitle, targetLabel, weakestLabel } from '@renderer/lib/format-practice'
import { usePreferences } from '@renderer/i18n/preferences'
import { ConfirmDelete } from './confirm-delete'
import { ScoreChart } from './score-chart'
import { SetDocumentEditor } from './set-document-editor'
import { SetLinksPicker } from './set-links-picker'
import { Section } from './section'
import { TargetSelect } from './target-select'
import { usePracticeData } from './use-practice-data'

interface QuestionRowProps {
  summary: PracticeQuestionSummary
  onOpen: () => void
  onSave: (text: string, targetSeconds: number | null, close: () => void) => void
  onDelete: () => void
}

function QuestionRow({ summary, onOpen, onSave, onDelete }: QuestionRowProps): JSX.Element {
  const { t, language } = usePreferences()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(summary.question.text)
  const [target, setTarget] = useState<number | null>(summary.question.targetSeconds)

  if (editing) {
    return (
      <form
        className="flex gap-2 border-b border-border px-5 py-2 last:border-b-0"
        onSubmit={(event) => {
          event.preventDefault()
          onSave(text, target, () => setEditing(false))
        }}
      >
        <Input aria-label={t.practice.questionText} className="flex-1" value={text} maxLength={MAX_QUESTION} onChange={(event) => setText(event.target.value)} />
        <TargetSelect testId="practice-question-edit-target" value={target} onChange={setTarget} />
        <Button type="submit" variant="primary">
          {t.common.save}
        </Button>
        <Button onClick={() => setEditing(false)}>{t.common.cancel}</Button>
      </form>
    )
  }

  return (
    <div data-testid="practice-question-row" className="flex items-center justify-between gap-3 border-b border-border px-5 py-2.5 text-sm transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <button type="button" data-testid="practice-question-open" className="min-w-0 flex-1 text-left" onClick={onOpen}>
        {summary.question.text}
      </button>
      {summary.question.targetSeconds !== null && (
        <span data-testid="practice-question-row-target" className="text-xs tabular-nums text-muted">
          {targetLabel(summary.question.targetSeconds, language)}
        </span>
      )}
      <span data-testid="practice-question-score" className="font-semibold tabular-nums">
        {formatScore(summary.score)}
      </span>
      <Button
        variant="ghost"
        aria-label={t.practice.editQuestion(summary.question.text)}
        onClick={() => {
          setText(summary.question.text)
          setTarget(summary.question.targetSeconds)
          setEditing(true)
        }}
      >
        {t.common.edit}
      </Button>
      <ConfirmDelete label={t.practice.deleteQuestion} testId="practice-question-delete" onConfirm={onDelete} />
    </div>
  )
}

function SetDocuments({ documents, onOpen }: { documents: PracticeDocumentRef[]; onOpen: (id: number) => void }): JSX.Element {
  const { t, language } = usePreferences()
  if (documents.length === 0) {
    return (
      <p data-testid="practice-set-documents" className="text-xs text-muted">
        {documentsLine(documents, language)}
      </p>
    )
  }
  return (
    <p data-testid="practice-set-documents" className="text-xs text-muted">
      {t.practice.documentsLabel}{' '}
      {documents.map((document, index) => (
        <Fragment key={document.id}>
          {index > 0 && ', '}
          <button
            type="button"
            data-testid="practice-set-document-open"
            aria-label={t.practice.editDocument(document.name)}
            className="underline-offset-2 hover:text-foreground hover:underline"
            onClick={() => onOpen(document.id)}
          >
            {document.name}
          </button>
        </Fragment>
      ))}
    </p>
  )
}

function SetCoaches({ coaches }: { coaches: PracticeCoachRef[] }): JSX.Element {
  const { t } = usePreferences()
  return (
    <p data-testid="practice-set-coaches" className="text-xs text-muted">
      {coaches.length === 0 ? t.practice.coachesNone : t.practice.coachesLine(coaches.map((coach) => coach.name).join(', '))}
    </p>
  )
}

interface SetPageProps {
  setId: number
  onBack: () => void
  onOpenQuestion: (questionId: number) => void
}

export function SetPage({ setId, onBack, onOpenQuestion }: SetPageProps): JSX.Element {
  const { t, language } = usePreferences()
  const fetchSet = useCallback(() => window.transcriptor.practice.getSet(setId), [setId])
  const { data, error, run } = usePracticeData(fetchSet)
  const [draft, setDraft] = useState('')
  const [draftTarget, setDraftTarget] = useState<number | null>(null)
  const [editingDocumentId, setEditingDocumentId] = useState<number | null>(null)
  const [choosingLinks, setChoosingLinks] = useState(false)

  const add = (event: FormEvent): void => {
    event.preventDefault()
    void run(async () => {
      await window.transcriptor.practice.createQuestion(setId, draft, draftTarget)
      setDraft('')
      setDraftTarget(null)
    })
  }

  const weakest = data === null ? null : weakestLabel(data.criteria, data.weakest, language)

  return (
    <>
      <div>
        <Button variant="ghost" data-testid="practice-back" onClick={onBack}>
          ← {t.practice.back}
        </Button>
      </div>
      {error && (
        <div data-testid="practice-error">
          <ErrorBanner message={error} />
        </div>
      )}
      {data && (
        <>
          <div className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-1">
              <h1 data-testid="practice-set-title" className="text-[26px] font-semibold leading-tight tracking-tight">
                {data.set.name}
              </h1>
              <p className="text-xs text-muted">
                {setSubtitle(data.set, language)} · {practicedLabel(data.practiced, data.questions.length, language)}
              </p>
              <div className="flex items-center gap-3">
                <div className="flex flex-col gap-1">
                  <SetDocuments documents={data.documents} onOpen={setEditingDocumentId} />
                  <SetCoaches coaches={data.coaches} />
                </div>
                {!choosingLinks && (
                  <Button variant="ghost" data-testid="practice-set-links-open" aria-label={t.practice.chooseLinksLabel} onClick={() => setChoosingLinks(true)}>
                    {t.practice.chooseLinks}
                  </Button>
                )}
              </div>
            </div>
            <span data-testid="practice-set-page-score" className="font-[family-name:var(--font-display)] text-4xl font-semibold tabular-nums text-accent">
              {formatScore(data.score)}
            </span>
          </div>
          {choosingLinks && (
            <SetLinksPicker
              documentIds={data.documents.map((document) => document.id)}
              coachIds={data.set.coachIds}
              onCancel={() => setChoosingLinks(false)}
              onSave={({ documents, documentIds, coachIds }) =>
                void run(async () => {
                  const { name, kind, language: setLanguage, context, evaluatorInstructions } = data.set
                  await window.transcriptor.practice.updateSet(setId, { name, kind, language: setLanguage, context, evaluatorInstructions, coachIds })
                  for (const update of documentLinkUpdates(documents, setId, documentIds)) {
                    await window.transcriptor.practice.updateDocument(update.id, update.input)
                  }
                  setChoosingLinks(false)
                })
              }
            />
          )}
          {editingDocumentId !== null && (
            <SetDocumentEditor
              key={editingDocumentId}
              documentId={editingDocumentId}
              onCancel={() => setEditingDocumentId(null)}
              onSave={(document, content) =>
                void run(async () => {
                  await window.transcriptor.practice.updateDocument(document.id, { name: document.name, content, setIds: document.setIds })
                  setEditingDocumentId(null)
                })
              }
            />
          )}
          {data.evolution.length > 0 && (
            <Section title={t.practice.scoreEvolution}>
              <div className="px-5 py-4">
                <ScoreChart points={data.evolution} />
              </div>
            </Section>
          )}
          {data.criteria.length > 0 && (
            <Section title={t.practice.criteria}>
              <div className="flex flex-col gap-1.5 px-5 py-4 text-sm">
                {weakest && (
                  <p data-testid="practice-weakest" className="pb-1 font-medium">
                    {weakest}
                  </p>
                )}
                {data.criteria.map((item) => (
                  <div key={item.key} className="flex justify-between gap-4">
                    <span>{PRACTICE_LABELS[language].criteria[item.key]}</span>
                    <span className="tabular-nums">{item.average}/20</span>
                  </div>
                ))}
              </div>
            </Section>
          )}
          <Section title={t.practice.questions}>
            <div className="flex flex-col">
              {data.questions.map((summary) => (
                <QuestionRow
                  key={summary.question.id}
                  summary={summary}
                  onOpen={() => onOpenQuestion(summary.question.id)}
                  onSave={(text, targetSeconds, close) =>
                    void run(async () => {
                      await window.transcriptor.practice.updateQuestion(summary.question.id, text, targetSeconds)
                      close()
                    })
                  }
                  onDelete={() => void run(() => window.transcriptor.practice.deleteQuestion(summary.question.id))}
                />
              ))}
              <form onSubmit={add} className="flex gap-2 px-5 py-3">
                <Input
                  data-testid="practice-question-input"
                  aria-label={t.practice.newQuestion}
                  className="flex-1"
                  value={draft}
                  maxLength={MAX_QUESTION}
                  placeholder={t.practice.questionPlaceholder}
                  onChange={(event) => setDraft(event.target.value)}
                />
                <TargetSelect testId="practice-question-target-select" value={draftTarget} onChange={setDraftTarget} />
                <Button type="submit" data-testid="practice-question-add" disabled={draft.trim() === ''}>
                  {t.practice.addQuestion}
                </Button>
              </form>
            </div>
          </Section>
        </>
      )}
    </>
  )
}
