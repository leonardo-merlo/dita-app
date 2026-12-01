import { useState, type JSX } from 'react'
import type { CoachReviewListItem } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { firstLine, formatReviewDate } from '@renderer/lib/format-coach'
import { usePreferences } from '@renderer/i18n/preferences'

interface HistoryProps {
  items: CoachReviewListItem[]
  onOpen: (id: number) => void
  onDelete: (id: number) => void
}

function HistoryRow({ item, onOpen, onDelete }: { item: CoachReviewListItem; onOpen: (id: number) => void; onDelete: (id: number) => void }): JSX.Element {
  const { t, language } = usePreferences()
  const [confirming, setConfirming] = useState(false)
  return (
    <div data-testid="coach-history-row" className="flex items-center justify-between gap-3 border-b border-border px-5 py-2 text-sm transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <button type="button" data-testid="coach-history-open" className="flex min-w-0 flex-1 gap-3 text-left" onClick={() => onOpen(item.id)}>
        <span className="shrink-0 text-muted">{formatReviewDate(item.createdAt, language)}</span>
        <span className="truncate">{firstLine(item.summary)}</span>
      </button>
      {confirming ? (
        <div className="flex gap-1">
          <Button variant="ghost" data-testid="coach-history-delete-confirm" onClick={() => onDelete(item.id)}>
            {t.common.delete}
          </Button>
          <Button variant="ghost" onClick={() => setConfirming(false)}>
            {t.common.cancel}
          </Button>
        </div>
      ) : (
        <Button variant="ghost" data-testid="coach-history-delete" aria-label={t.coach.deleteReview} onClick={() => setConfirming(true)}>
          {t.common.delete}
        </Button>
      )}
    </div>
  )
}

export function ReviewHistory({ items, onOpen, onDelete }: HistoryProps): JSX.Element {
  return (
    <div className="flex flex-col">
      {items.map((item) => (
        <HistoryRow key={item.id} item={item} onOpen={onOpen} onDelete={onDelete} />
      ))}
    </div>
  )
}
