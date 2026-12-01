import { useEffect, useRef, type JSX } from 'react'
import type { NoteSegment } from '@shared/notes'
import { useT } from '@renderer/i18n/preferences'
import { formatOffset, speakerLabel } from '@renderer/lib/format-note'
import { cn } from '@renderer/lib/cn'

interface SegmentListProps {
  segments: NoteSegment[]
  testId: string
  emptyText: string
  followLatest?: boolean
}

export function SegmentList({ segments, testId, emptyText, followLatest = false }: SegmentListProps): JSX.Element {
  const t = useT()
  const end = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (followLatest) end.current?.scrollIntoView({ block: 'end' })
  }, [followLatest, segments.length])

  if (segments.length === 0) return <p className="px-1 py-6 text-center text-sm text-muted">{emptyText}</p>
  return (
    <div className="flex flex-col gap-3">
      {segments.map((segment) => (
        <div key={segment.id} data-testid={testId} className="flex flex-col gap-0.5">
          <div className="flex items-baseline gap-2 text-xs">
            <span className={cn('font-semibold', segment.speaker === 'me' ? 'text-accent' : 'text-foreground')}>
              {speakerLabel(segment.speaker, t.notetaker)}
            </span>
            <span className="text-muted">{formatOffset(segment.startedMs)}</span>
          </div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{segment.text}</p>
        </div>
      ))}
      <div ref={end} />
    </div>
  )
}
