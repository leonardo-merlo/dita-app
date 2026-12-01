import { useState, type FormEvent, type JSX } from 'react'
import { fillerWordError, MAX_FILLER_LENGTH } from '@shared/insights'
import type { FillerWordStat, InsightsPeriod } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { formatChange, formatRate } from '@renderer/lib/format-insights'
import { usePreferences } from '@renderer/i18n/preferences'

interface FillerWordsSectionProps {
  stats: FillerWordStat[]
  list: string[]
  period: InsightsPeriod
  onChange: (list: string[]) => Promise<boolean>
}

export function FillerWordsSection({ stats, list, period, onChange }: FillerWordsSectionProps): JSX.Element {
  const { t, language } = usePreferences()
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    const problem = fillerWordError(draft, list)
    if (problem) {
      setError(t.insights.fillerError(problem))
      return
    }
    setBusy(true)
    const saved = await onChange([...list, draft.trim()])
    setBusy(false)
    if (saved) setDraft('')
  }

  const remove = async (word: string): Promise<void> => {
    setBusy(true)
    await onChange(list.filter((item) => item !== word))
    setBusy(false)
  }

  return (
    <div className="flex flex-col">
      {stats.map((stat) => {
        const change = formatChange(stat.changePercent, period, language)
        return (
          <div key={stat.word} data-testid="filler-row" className="flex items-center gap-4 border-b border-border px-5 py-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{stat.word}</span>
            <span data-testid="filler-count" className="font-semibold tabular-nums">{stat.count}</span>
            <span className="w-36 text-right text-xs text-muted">{formatRate(stat.per100, language)}</span>
            {change && <span className="w-44 text-right text-xs text-muted">{change}</span>}
            <Button variant="ghost" aria-label={t.insights.removeItem(stat.word)} data-testid="filler-remove" disabled={busy} onClick={() => void remove(stat.word)}>
              ×
            </Button>
          </div>
        )
      })}
      <form onSubmit={(event) => void add(event)} className="flex items-center gap-2 px-5 py-3">
        <Input
          data-testid="filler-input"
          aria-label={t.insights.addFiller}
          placeholder={t.insights.addFillerPlaceholder}
          value={draft}
          maxLength={MAX_FILLER_LENGTH}
          onChange={(event) => {
            setDraft(event.target.value)
            setError(null)
          }}
          className="w-56"
        />
        <Button type="submit" data-testid="filler-add" disabled={busy || draft.trim() === ''}>
          {t.common.add}
        </Button>
        {error && (
          <p role="alert" data-testid="filler-error" className="text-xs text-danger">
            {error}
          </p>
        )}
      </form>
    </div>
  )
}
