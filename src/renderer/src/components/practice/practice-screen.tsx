import { useState, type JSX, type ReactNode } from 'react'
import { CoachChat } from '@renderer/components/coaches/coach-chat'
import { CoachList } from '@renderer/components/coaches/coach-list'
import { PageHeader } from '@renderer/components/layout/page-header'
import { usePreferences } from '@renderer/i18n/preferences'
import { cn } from '@renderer/lib/cn'
import { DocumentList } from './document-list'
import { QuestionPage } from './question-page'
import { SetList } from './set-list'
import { SetPage } from './set-page'

type Level =
  | { kind: 'sets' }
  | { kind: 'documents' }
  | { kind: 'coaches' }
  | { kind: 'set'; setId: number }
  | { kind: 'question'; setId: number; questionId: number }
  | { kind: 'coach'; coachId: number }

interface TabButtonProps {
  active: boolean
  testId: string
  onClick: () => void
  children: ReactNode
}

function TabButton({ active, testId, onClick, children }: TabButtonProps): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'h-8 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        active ? 'bg-accent text-on-accent' : 'text-muted hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

export function PracticeScreen(): JSX.Element {
  const { t } = usePreferences()
  const [level, setLevel] = useState<Level>({ kind: 'sets' })
  const top = level.kind === 'sets' || level.kind === 'documents' || level.kind === 'coaches'
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {top && (
        <PageHeader title={t.practice.title} subtitle={t.practice.subtitle}>
          <div className="flex rounded-xl border border-border bg-surface p-1">
            <TabButton active={level.kind === 'sets'} testId="practice-tab-sets" onClick={() => setLevel({ kind: 'sets' })}>
              {t.practice.sets}
            </TabButton>
            <TabButton active={level.kind === 'documents'} testId="practice-tab-documents" onClick={() => setLevel({ kind: 'documents' })}>
              {t.practice.documents}
            </TabButton>
            <TabButton active={level.kind === 'coaches'} testId="practice-tab-coaches" onClick={() => setLevel({ kind: 'coaches' })}>
              {t.practice.coaches}
            </TabButton>
          </div>
        </PageHeader>
      )}
      {level.kind === 'sets' && <SetList onOpen={(setId) => setLevel({ kind: 'set', setId })} />}
      {level.kind === 'documents' && <DocumentList />}
      {level.kind === 'coaches' && <CoachList onOpen={(coachId) => setLevel({ kind: 'coach', coachId })} />}
      {level.kind === 'coach' && <CoachChat key={level.coachId} coachId={level.coachId} onBack={() => setLevel({ kind: 'coaches' })} />}
      {level.kind === 'set' && (
        <SetPage
          key={level.setId}
          setId={level.setId}
          onBack={() => setLevel({ kind: 'sets' })}
          onOpenQuestion={(questionId) => setLevel({ kind: 'question', setId: level.setId, questionId })}
        />
      )}
      {level.kind === 'question' && (
        <QuestionPage key={level.questionId} questionId={level.questionId} onBack={() => setLevel({ kind: 'set', setId: level.setId })} />
      )}
    </div>
  )
}
