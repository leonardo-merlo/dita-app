import { useState, type JSX, type ReactNode } from 'react'
import { CRITERIA } from '@shared/practice'
import type { PracticeAttempt, PracticeComment, PracticeDirection } from '@shared/types'
import { PRACTICE_LABELS, structureSteps, timingLine, voiceLines } from '@renderer/lib/format-practice'
import { readOpenBlocks, toggleBlock, writeOpenBlocks, type FeedbackBlock } from '@renderer/lib/open-blocks'
import { usePreferences } from '@renderer/i18n/preferences'

function Heading({ children }: { children: ReactNode }): JSX.Element {
  return <h3 className="text-sm font-semibold text-foreground">{children}</h3>
}

function Label({ children }: { children: ReactNode }): JSX.Element {
  return <span className="text-muted">{children}</span>
}

interface CollapsibleProps {
  block: FeedbackBlock | 'comments'
  title: string
  open: boolean
  onToggle: () => void
  children: ReactNode
}

function Collapsible({ block, title, open, onToggle, children }: CollapsibleProps): JSX.Element {
  return (
    <div className="flex flex-col gap-2 border-t border-border pt-4">
      <h3>
        <button
          type="button"
          data-testid={`practice-block-${block}-toggle`}
          aria-expanded={open}
          className="flex w-full items-center justify-between gap-3 rounded text-left text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          onClick={onToggle}
        >
          {title}
          <span aria-hidden="true" className="text-muted">
            {open ? '−' : '+'}
          </span>
        </button>
      </h3>
      {open && (
        <div data-testid={`practice-block-${block}`} className="flex flex-col gap-3">
          {children}
        </div>
      )}
    </div>
  )
}

function DirectionBlock({ direction }: { direction: PracticeDirection }): JSX.Element {
  const { t, language } = usePreferences()
  const labels = PRACTICE_LABELS[language]
  return (
    <div data-testid="practice-direction" className="flex flex-col gap-3 rounded-xl border border-accent/30 bg-accent/5 px-4 py-3">
      {direction.structure && (
        <div className="flex flex-col gap-1">
          <Label>{t.practice.structure(labels.frameworks[direction.structure.framework].name)}</Label>
          <span className="text-xs text-muted">{direction.structure.why}</span>
          <ol className="flex flex-col gap-0.5">
            {structureSteps(direction.structure, language).map((step, index) => (
              <li key={`${index}-${step.name}`} data-testid="practice-direction-step">
                <span aria-hidden="true">{step.mark}</span>
                <span className="sr-only">{step.covered ? t.practice.covered : t.practice.notCovered}</span> <span className="font-medium">{step.name}</span>
                <span className="text-muted"> · {step.tip}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      {direction.missing.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label>{t.practice.missingTopics}</Label>
          <ul className="list-disc pl-5">
            {direction.missing.map((topic, index) => (
              <li key={`${index}-${topic}`}>{topic}</li>
            ))}
          </ul>
        </div>
      )}
      {direction.adjustments.length > 0 && (
        <div className="flex flex-col gap-1">
          <Label>{t.practice.adjustments}</Label>
          {direction.adjustments.map((item, index) => (
            <div key={index} data-testid="practice-adjustment" className="flex flex-col gap-0.5">
              <span>
                <span className="font-medium">{labels.adjustments[item.action]}:</span> “{item.text}”
              </span>
              <span className="text-xs text-muted">{item.why}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function CoachComments({ comments, commenting }: { comments: PracticeComment[]; commenting: boolean }): JSX.Element {
  const { t } = usePreferences()
  const [open, setOpen] = useState(true)
  return (
    <Collapsible block="comments" title={t.practice.coachComments} open={open} onToggle={() => setOpen((current) => !current)}>
      {comments.map((comment) => (
        <p key={comment.id} data-testid="practice-coach-comment" className="leading-relaxed">
          <span className="font-semibold">{comment.coachName}:</span> {comment.text}
        </p>
      ))}
      {commenting && (
        <p data-testid="practice-coaches-commenting" className="text-muted">
          {t.practice.coachesCommenting}
        </p>
      )}
    </Collapsible>
  )
}

function hasDirectionContent(direction: PracticeDirection): boolean {
  return direction.structure !== null || direction.missing.length > 0 || direction.adjustments.length > 0
}

export function FeedbackPanel({ attempt }: { attempt: PracticeAttempt }): JSX.Element {
  const { t, language } = usePreferences()
  const [open, setOpen] = useState<FeedbackBlock[]>(readOpenBlocks)
  const { feedback } = attempt
  const direction = feedback?.direction ?? null
  const voice = voiceLines(attempt.voice, language)
  const selfQuestions = direction?.selfQuestions ?? []
  const timing = direction?.timing ?? null

  const toggle = (block: FeedbackBlock): void => {
    setOpen((current) => {
      const next = toggleBlock(current, block)
      writeOpenBlocks(next)
      return next
    })
  }

  const blockProps = (block: FeedbackBlock): { block: FeedbackBlock; open: boolean; onToggle: () => void } => ({
    block,
    open: open.includes(block),
    onToggle: () => toggle(block)
  })

  return (
    <div className="flex flex-col gap-5 px-5 py-4 text-sm">
      {feedback === null ? (
        <p data-testid="practice-attempt-error" className="text-muted">
          {attempt.error ?? t.practice.scoringAnswer}
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <span data-testid="practice-feedback-score" className="font-[family-name:var(--font-display)] text-4xl font-semibold tabular-nums text-accent">
                {attempt.score}
              </span>
              <span className="text-muted">/ 100</span>
            </div>
            <p data-testid="practice-feedback-summary" className="leading-relaxed">{feedback.summary}</p>
            {feedback.progress && <p className="text-muted">{feedback.progress}</p>}
          </div>
          {feedback.fixes.length > 0 && (
            <div className="flex flex-col gap-2">
              <Heading>{t.practice.fixes}</Heading>
              {feedback.fixes.map((fix, index) => (
                <div key={index} data-testid="practice-fix" className="flex flex-col gap-1 rounded-xl border border-border bg-background/40 px-4 py-3">
                  <span>
                    <span className="text-muted">{t.practice.youSaid}</span> “{fix.youSaid}”
                  </span>
                  <span>
                    <span className="font-medium text-accent">{t.practice.try}</span> “{fix.tryInstead}”
                  </span>
                  <span className="text-xs text-muted">{fix.why}</span>
                </div>
              ))}
            </div>
          )}
          <Collapsible {...blockProps('criteria')} title={t.practice.criteria}>
            {CRITERIA.map((key) => (
              <div key={key} data-testid="practice-feedback-criterion" className="flex flex-col gap-0.5">
                <div className="flex justify-between gap-4">
                  <span>{PRACTICE_LABELS[language].criteria[key]}</span>
                  <span className="tabular-nums">{feedback.criteria[key].score}/20</span>
                </div>
                <span className="text-xs text-muted">{feedback.criteria[key].reason}</span>
              </div>
            ))}
          </Collapsible>
          <Collapsible {...blockProps('strengths')} title={t.practice.strengths}>
            <ul className="list-disc pl-5">
              {feedback.strengths.map((strength, index) => (
                <li key={`${index}-${strength}`}>{strength}</li>
              ))}
            </ul>
          </Collapsible>
          {direction && hasDirectionContent(direction) && (
            <Collapsible {...blockProps('direction')} title={t.practice.howToImprove}>
              <DirectionBlock direction={direction} />
            </Collapsible>
          )}
        </>
      )}
      <Collapsible {...blockProps('answer')} title={t.practice.answerBlock}>
        <div className="flex flex-col gap-1">
          <Label>{t.practice.yourAnswer}</Label>
          <p data-testid="practice-answer-text" className="whitespace-pre-wrap text-muted">
            {attempt.answerText}
          </p>
        </div>
        {feedback !== null && (
          <details>
            <summary data-testid="practice-example-toggle" className="cursor-pointer text-xs font-medium uppercase tracking-wider text-muted">
              {t.practice.seeExample}
            </summary>
            <p data-testid="practice-rewrite" className="whitespace-pre-wrap pt-2">
              {feedback.rewrite}
            </p>
          </details>
        )}
      </Collapsible>
      {(selfQuestions.length > 0 || timing !== null || voice.length > 0) && (
        <Collapsible {...blockProps('reflection')} title={t.practice.reflectionBlock}>
          {selfQuestions.length > 0 && (
            <div className="flex flex-col gap-1">
              <Label>{t.practice.selfQuestions}</Label>
              <ul className="list-disc pl-5">
                {selfQuestions.map((question, index) => (
                  <li key={`${index}-${question}`}>{question}</li>
                ))}
              </ul>
            </div>
          )}
          {timing && (
            <div className="flex flex-col gap-0.5">
              <Label>{t.practice.timing}</Label>
              <span data-testid="practice-timing">{timingLine(attempt.durationMs, timing.targetSeconds, language)}</span>
              <span className="text-xs text-muted">{timing.advice}</span>
            </div>
          )}
          {voice.length > 0 && (
            <div className="flex flex-col gap-1">
              <Label>{t.practice.yourVoice}</Label>
              {voice.map((line) => (
                <div key={line.label} className="flex justify-between gap-4">
                  <span>{line.label}</span>
                  <span className="tabular-nums">{line.value}</span>
                </div>
              ))}
            </div>
          )}
        </Collapsible>
      )}
      {feedback !== null && (attempt.commenting || attempt.comments.length > 0) && (
        <CoachComments comments={attempt.comments} commenting={attempt.commenting} />
      )}
    </div>
  )
}
