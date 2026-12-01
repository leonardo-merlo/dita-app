import { useCallback, useEffect, useState, type JSX } from 'react'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { formatReviewDate } from '@renderer/lib/format-coach'
import { formatScore, targetLabel } from '@renderer/lib/format-practice'
import { usePreferences } from '@renderer/i18n/preferences'
import { AttemptBars } from './attempt-bars'
import { AttemptList } from './attempt-list'
import { FeedbackPanel } from './feedback-panel'
import { Section } from './section'
import { usePracticeData } from './use-practice-data'

const EXPIRY_MARGIN_MS = 100

export function QuestionPage({ questionId, onBack }: { questionId: number; onBack: () => void }): JSX.Element {
  const { t, language } = usePreferences()
  const fetchQuestion = useCallback(() => window.transcriptor.practice.getQuestion(questionId), [questionId])
  const fetchView = useCallback(() => window.transcriptor.practice.view(), [])
  const question = usePracticeData(fetchQuestion)
  const view = usePracticeData(fetchView)
  const [openedId, setOpenedId] = useState<number | null>(null)

  useEffect(() => () => void window.transcriptor.practice.cancel(), [])

  const expiresAt = view.data?.armed?.expiresAt ?? null
  const reloadView = view.reload
  useEffect(() => {
    if (expiresAt === null) return
    const timer = setTimeout(() => void reloadView(), Math.max(0, new Date(expiresAt).getTime() - Date.now()) + EXPIRY_MARGIN_MS)
    return () => clearTimeout(timer)
  }, [expiresAt, reloadView])

  const armedHere = view.data?.armed?.questionId === questionId
  const attempts = question.data?.attempts ?? []
  const scoring = attempts.some((attempt) => attempt.status === 'scoring')
  const opened = attempts.find((attempt) => attempt.id === openedId) ?? null
  const shown = opened ?? attempts.find((attempt) => attempt.status === 'done') ?? null
  const error = question.error ?? view.error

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
      {question.data && (
        <>
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-1">
              <p className="text-xs text-muted">{question.data.set.name}</p>
              <h1 data-testid="practice-question-title" className="text-[22px] font-semibold leading-tight tracking-tight">
                {question.data.question.text}
              </h1>
              {question.data.question.targetSeconds !== null && (
                <p data-testid="practice-question-target" className="text-xs text-muted">
                  {t.practice.target(targetLabel(question.data.question.targetSeconds, language))}
                </p>
              )}
            </div>
            <span data-testid="practice-question-page-score" className="font-[family-name:var(--font-display)] text-4xl font-semibold tabular-nums text-accent">
              {formatScore(question.data.score)}
            </span>
          </div>
          <div className="flex flex-col gap-2">
            {armedHere ? (
              <div className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-3">
                <span className="size-2 rounded-full bg-accent motion-safe:animate-pulse" aria-hidden="true" />
                <p data-testid="practice-armed" className="flex-1 text-sm font-medium">
                  {t.practice.armed}
                </p>
                <Button data-testid="practice-cancel" onClick={() => void view.run(() => window.transcriptor.practice.cancel())}>
                  {t.common.cancel}
                </Button>
              </div>
            ) : (
              <div>
                <Button variant="primary" data-testid="practice-answer" onClick={() => void view.run(() => window.transcriptor.practice.arm(questionId))}>
                  {t.practice.answer}
                </Button>
              </div>
            )}
            {armedHere && view.data?.notice && (
              <p data-testid="practice-notice" className="text-sm text-muted">
                {view.data.notice}
              </p>
            )}
            <p className="text-xs text-muted">
              {t.practice.privacyNote}
            </p>
            {view.data && !view.data.hasApiKey && <p className="text-sm text-muted">{t.practice.needsKey}</p>}
            {scoring && (
              <p data-testid="practice-scoring" className="text-sm text-muted">
                {t.practice.scoringAnswer}
              </p>
            )}
          </div>
          {attempts.some((attempt) => attempt.score !== null) && (
            <Section title={t.practice.scores}>
              <div className="px-5 py-4">
                <AttemptBars attempts={attempts} />
              </div>
            </Section>
          )}
          {shown && (
            <Section title={opened ? t.practice.answerOf(formatReviewDate(opened.createdAt, language)) : t.practice.latestFeedback}>
              <FeedbackPanel key={shown.id} attempt={shown} />
            </Section>
          )}
          {opened && (
            <div>
              <Button onClick={() => setOpenedId(null)}>{t.practice.backToLatest}</Button>
            </div>
          )}
          {attempts.length > 0 && (
            <Section title={t.practice.answers}>
              <AttemptList
                attempts={attempts}
                onOpen={setOpenedId}
                onRescore={(id) => void question.run(() => window.transcriptor.practice.rescore(id))}
                onDelete={(id) =>
                  void question.run(async () => {
                    await window.transcriptor.practice.deleteAttempt(id)
                    setOpenedId((current) => (current === id ? null : current))
                  })
                }
              />
            </Section>
          )}
        </>
      )}
    </>
  )
}
