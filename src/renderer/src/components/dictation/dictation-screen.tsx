import { messageOf } from '@shared/text'
import { useCallback, useEffect, useRef, useState, type JSX } from 'react'
import type { DictationRecord } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Card, EmptyState, SectionLabel } from '@renderer/components/ui/card'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { stopAudio } from '@renderer/lib/audio-player'
import { groupByDay } from '@renderer/lib/group-by-day'
import { useT, usePreferences } from '@renderer/i18n/preferences'
import { PageHeader } from '@renderer/components/layout/page-header'
import { StylePicker } from '@renderer/components/style/style-picker'
import { HistoryRow } from './history-row'

const SEARCH_DEBOUNCE_MS = 200

export function DictationScreen(): JSX.Element {
  const [records, setRecords] = useState<DictationRecord[]>([])
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [wisprRunning, setWisprRunning] = useState(false)
  const [newVersion, setNewVersion] = useState<string | null>(null)
  const { language } = usePreferences()
  const t = useT()
  const requestCounter = useRef(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      stopAudio()
    }
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(timer)
  }, [query])

  const refresh = useCallback(async (): Promise<void> => {
    requestCounter.current += 1
    const request = requestCounter.current
    try {
      const list = await window.transcriptor.history.list(debouncedQuery)
      if (mounted.current && request === requestCounter.current) setRecords(list)
    } catch (listError) {
      if (mounted.current && request === requestCounter.current) setError(messageOf(listError))
    }
  }, [debouncedQuery])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => window.transcriptor.history.onChanged(() => void refresh()), [refresh])

  useEffect(() => {
    const check = (): void => {
      window.transcriptor.system
        .isWisprFlowRunning()
        .then((running) => {
          if (mounted.current) setWisprRunning(running)
        })
        .catch(() => undefined)
    }
    check()
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [])

  useEffect(() => {
    const load = (): void => {
      window.transcriptor.release
        .status()
        .then((status) => {
          if (mounted.current) setNewVersion(status.state === 'available' ? status.latestVersion : null)
        })
        .catch(() => undefined)
    }
    load()
    return window.transcriptor.release.onChanged(load)
  }, [])

  const retry = async (id: number): Promise<void> => {
    setError(null)
    try {
      await window.transcriptor.history.retry(id)
    } catch (retryError) {
      if (mounted.current) setError(messageOf(retryError))
    }
    await refresh()
  }

  const remove = async (id: number): Promise<void> => {
    await window.transcriptor.history.remove(id)
    await refresh()
  }

  const groups = groupByDay(records, new Date(), t.dictation, language)

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.dictation.title} subtitle={t.dictation.subtitle}>
        <Input
          data-testid="history-search"
          aria-label={t.dictation.searchLabel}
          placeholder={t.common.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-64"
        />
      </PageHeader>
      <StylePicker />
      {newVersion && (
        <div data-testid="update-available" className="flex items-center justify-between gap-4 rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-foreground">
          <span>{t.dictation.updateAvailable(newVersion)}</span>
          <Button data-testid="update-available-install" onClick={() => void window.transcriptor.release.install()}>
            {t.dictation.updateNow}
          </Button>
        </div>
      )}
      {wisprRunning && (
        <p data-testid="wispr-running" className="rounded-xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm text-foreground">
          {t.dictation.wisprRunning}
        </p>
      )}
      {error && <ErrorBanner message={error} />}
      {groups.length === 0 && <EmptyState>{t.dictation.empty}</EmptyState>}
      {groups.map((group) => (
        <section key={group.label} className="flex flex-col gap-2">
          <SectionLabel>{group.label}</SectionLabel>
          <Card>
            {group.records.map((record) => (
              <HistoryRow key={record.id} record={record} onRetry={retry} onRemove={remove} onError={setError} />
            ))}
          </Card>
        </section>
      ))}
    </div>
  )
}
