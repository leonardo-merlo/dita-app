import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { messageOf } from '@shared/text'
import type { CoachReviewDetail, CoachView } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { formatReviewDate, formatUpdatedAt } from '@renderer/lib/format-coach'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Card, EmptyState } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { FocusCard } from './focus-card'
import { FocusPicker } from './focus-picker'
import { ReviewHistory } from './review-history'
import { ReviewPanel } from './review-panel'

function Section({ title, note, children }: { title: string; note?: ReactNode; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-lg font-bold text-accent">{title}</h2>
      {note}
      <Card className="overflow-hidden">{children}</Card>
    </section>
  )
}

export function CoachScreen(): JSX.Element {
  const { t, language } = usePreferences()
  const [view, setView] = useState<CoachView | null>(null)
  const [opened, setOpened] = useState<CoachReviewDetail | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)
  const requestCounter = useRef(0)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const load = useCallback(async (): Promise<void> => {
    const request = ++requestCounter.current
    try {
      const loaded = await window.transcriptor.coach.view()
      if (mounted.current && request === requestCounter.current) setView(loaded)
    } catch (loadError) {
      if (mounted.current && request === requestCounter.current) setError(messageOf(loadError))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => window.transcriptor.history.onChanged(() => void load()), [load])

  useEffect(() => window.transcriptor.coach.onChanged(() => void load()), [load])

  const run = async (action: () => Promise<unknown>): Promise<void> => {
    setError(null)
    try {
      await action()
    } catch (actionError) {
      if (mounted.current) setError(messageOf(actionError))
    }
    await load()
  }

  const review = async (): Promise<void> => {
    setReviewing(true)
    await run(async () => {
      await window.transcriptor.coach.review()
      if (mounted.current) setOpened(null)
    })
    if (mounted.current) setReviewing(false)
  }

  const open = (id: number): void => {
    void run(async () => {
      const detail = await window.transcriptor.coach.getReview(id)
      if (mounted.current) setOpened(detail)
    })
  }

  const remove = (id: number): void => {
    void run(async () => {
      await window.transcriptor.coach.deleteReview(id)
      if (mounted.current) setOpened((current) => (current?.review.id === id ? null : current))
    })
  }

  const busy = reviewing || view?.reviewing === true
  const latest = view?.latest ?? null
  const shown = opened ?? latest
  const hasActiveFocus = view?.focus?.focus.status === 'active'
  const updatedOn = (iso: string): string => {
    const { date, time } = formatUpdatedAt(iso, language)
    return t.coach.updatedOn(date, time)
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.coach.title} subtitle={t.coach.subtitle}>
        <Button variant="primary" data-testid="coach-review" disabled={busy || view === null || !view.canReview} onClick={() => void review()}>
          {t.coach.reviewWeek}
        </Button>
      </PageHeader>
      <div className="flex flex-col gap-1 text-xs text-muted">
        <p>{t.coach.privacyNote}</p>
        {latest && <p data-testid="coach-last-review">{t.coach.lastReview(formatReviewDate(latest.review.createdAt, language))}</p>}
      </div>
      {busy && (
        <p data-testid="coach-reviewing" className="text-sm text-muted">
          {t.coach.reviewing}
        </p>
      )}
      {view && !view.canReview && !busy && (
        <p data-testid="coach-not-enough" className="text-sm text-muted">
          {t.coach.notEnough}
        </p>
      )}
      {view && !view.hasApiKey && <p className="text-sm text-muted">{t.coach.needsKey}</p>}
      {error && (
        <div data-testid="coach-error">
          <ErrorBanner message={error} />
        </div>
      )}
      {view?.focus && (
        <Section title={t.coach.focusOfWeek}>
          <FocusCard progress={view.focus} onTargetChange={(targetPercent) => void run(() => window.transcriptor.coach.updateFocusTarget(targetPercent))} />
        </Section>
      )}
      {view && shown === null && (
        <div data-testid="coach-empty">
          <EmptyState>{t.coach.empty}</EmptyState>
        </div>
      )}
      {shown && (
        <Section
          title={opened ? t.coach.reviewOf(formatReviewDate(opened.review.createdAt, language)) : t.coach.latestReview}
          note={
            opened ? undefined : (
              <p data-testid="coach-latest-updated" className="px-1 text-xs text-muted">
                {updatedOn(shown.review.createdAt)}
              </p>
            )
          }
        >
          <ReviewPanel detail={shown} />
        </Section>
      )}
      {opened && (
        <div>
          <Button data-testid="coach-back" onClick={() => setOpened(null)}>
            {t.coach.backToLatest}
          </Button>
        </div>
      )}
      {!opened && latest && latest.review.focusOptions.length > 0 && (
        <Section title={t.coach.pickFocus}>
          <FocusPicker
            key={latest.review.id}
            options={latest.review.focusOptions}
            hasActiveFocus={hasActiveFocus}
            onStart={(optionIndex, targetPercent) => void run(() => window.transcriptor.coach.startFocus(latest.review.id, optionIndex, targetPercent))}
          />
        </Section>
      )}
      {view && view.history.length > 0 && (
        <Section title={t.coach.history}>
          <ReviewHistory items={view.history} onOpen={open} onDelete={remove} />
        </Section>
      )}
    </div>
  )
}
