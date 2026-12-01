import { useCallback, useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { INSIGHTS_PERIODS, isValidTypingWpm, MAX_TYPING_WPM, MIN_TYPING_WPM } from '@shared/insights'
import { messageOf } from '@shared/text'
import type { AppSettings, InsightsPeriod, InsightsView } from '@shared/types'
import { WisprImportDialog } from '@renderer/components/import/wispr-import-dialog'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { formatMinutes, formatNumber, formatPeak, formatSaved, PERIOD_LABELS } from '@renderer/lib/format-insights'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Card, SectionLabel } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { ActivityHeatmap } from './activity-heatmap'
import { FillerWordsSection } from './filler-words-section'
import { HourBars } from './hour-bars'
import { RankedList } from './ranked-list'

function Section({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{title}</SectionLabel>
      <Card className="overflow-hidden">{children}</Card>
    </section>
  )
}

function StatCard({ label, value, testId }: { label: string; value: string; testId: string }): JSX.Element {
  return (
    <Card className="flex flex-col gap-3 px-5 py-4">
      <span className="text-xs font-medium text-muted">{label}</span>
      <span data-testid={testId} className="font-[family-name:var(--font-display)] text-[28px] font-semibold leading-none tracking-tight tabular-nums">
        {value}
      </span>
    </Card>
  )
}

export function InsightsScreen(): JSX.Element {
  const { t, language } = usePreferences()
  const [period, setPeriod] = useState<InsightsPeriod>('30d')
  const [view, setView] = useState<InsightsView | null>(null)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [wpmEpoch, setWpmEpoch] = useState(0)
  const requestCounter = useRef(0)
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const refresh = useCallback(async (): Promise<void> => {
    requestCounter.current += 1
    const request = requestCounter.current
    setLoading(true)
    try {
      const loaded = await window.transcriptor.insights.get(period)
      if (mounted.current && request === requestCounter.current && loaded !== null) {
        setView(loaded)
        setError(null)
      }
    } catch (loadError) {
      if (mounted.current && request === requestCounter.current) setError(messageOf(loadError))
    } finally {
      if (mounted.current && request === requestCounter.current) setLoading(false)
    }
  }, [period])

  const refreshRef = useRef(refresh)
  refreshRef.current = refresh

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => window.transcriptor.history.onChanged(() => void refreshRef.current()), [])

  const loadSettings = useCallback((): void => {
    window.transcriptor.settings
      .get()
      .then((loaded) => {
        if (!mounted.current) return
        setSettings(loaded.settings)
        setSettingsError(null)
      })
      .catch((loadError: unknown) => {
        if (mounted.current) setSettingsError(messageOf(loadError))
      })
  }, [])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  const retry = (): void => {
    if (settings === null) loadSettings()
    void refresh()
  }

  const saveSettings = async (patch: Partial<AppSettings>): Promise<boolean> => {
    try {
      const saved = await window.transcriptor.settings.update(patch)
      if (mounted.current) setSettings(saved.settings)
    } catch (saveError) {
      if (mounted.current) setError(messageOf(saveError))
      return false
    }
    await refreshRef.current()
    return true
  }

  const saveTypingWpm = async (raw: string): Promise<void> => {
    const value = Number(raw)
    const saved = settings !== null && isValidTypingWpm(value) && value !== settings.typingWpm ? await saveSettings({ typingWpm: value }) : false
    if (!saved && mounted.current) setWpmEpoch((epoch) => epoch + 1)
  }

  const insights = view?.insights ?? null
  const patterns = insights?.patterns ?? null
  const empty = insights !== null && insights.totals.dictations === 0
  const shownError = error ?? settingsError
  const periodOptions = INSIGHTS_PERIODS.map((value) => ({ value, label: PERIOD_LABELS[language][value] }))
  const noDictations = t.insights.noDictations

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <PageHeader title={t.insights.title} subtitle={t.insights.subtitle}>
        {loading && insights !== null && <span className="text-xs text-muted">{t.insights.updating}</span>}
        <NativeSelect label={t.insights.period} testId="insights-period" value={period} options={periodOptions} onValueChange={(value) => setPeriod(value as InsightsPeriod)} />
      </PageHeader>
      {shownError && (
        <div data-testid="insights-error" className="flex items-center gap-3">
          <div className="flex-1">
            <ErrorBanner message={shownError} />
          </div>
          <Button data-testid="insights-retry" onClick={retry}>
            {t.insights.tryAgain}
          </Button>
        </div>
      )}
      {view !== null && view.insights.importedCount === 0 && view.wisprAvailable && (
        <Card className="flex items-center justify-between gap-4 px-5 py-3 text-sm">
          <span className="text-muted">{t.insights.importPrompt}</span>
          <Button data-testid="insights-import" onClick={() => setImporting(true)}>
            {t.common.importFromWispr}
          </Button>
        </Card>
      )}
      {insights === null ? (
        <p data-testid="insights-loading" className="text-sm text-muted">
          {error === null ? t.insights.analyzing : ''}
        </p>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-3">
            <StatCard label={t.insights.words} value={formatNumber(insights.totals.words, language)} testId="insights-words" />
            <StatCard label={t.insights.dictations} value={formatNumber(insights.totals.dictations, language)} testId="insights-dictations" />
            <StatCard label={t.insights.minutesRecorded} value={formatMinutes(insights.totals.minutes, language)} testId="insights-minutes" />
            <StatCard label={t.insights.averageWpm} value={insights.totals.wpm === null ? '—' : String(insights.totals.wpm)} testId="insights-wpm" />
          </div>
          <Card className="flex flex-wrap items-center gap-2 px-5 py-3 text-sm">
            <span data-testid="insights-saved">{t.insights.savedPrefix(formatSaved(insights.totals.savedMinutes))}</span>
            {settings && (
              <Input
                key={wpmEpoch}
                data-testid="insights-typing-wpm"
                aria-label={t.insights.typingSpeed}
                type="number"
                min={MIN_TYPING_WPM}
                max={MAX_TYPING_WPM}
                defaultValue={settings.typingWpm}
                onBlur={(event) => void saveTypingWpm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur()
                }}
                className="w-20"
              />
            )}
            <span>WPM</span>
            <span className="ml-auto flex gap-2">
              <span data-testid="insights-day-streak" className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
                🔥 {t.insights.dayStreak(insights.streaks.days)}
              </span>
              <span data-testid="insights-week-streak" className="rounded-full bg-accent/15 px-3 py-1 text-xs font-semibold text-accent">
                🔥 {t.insights.weekStreak(insights.streaks.weeks)}
              </span>
            </span>
          </Card>
          <Section title={t.insights.activity}>
            <ActivityHeatmap days={insights.heatmap} />
          </Section>
          <Section title={t.insights.peakTime}>
            <div className="flex flex-col gap-4 px-5 py-4 text-sm">
              <p data-testid="insights-peak">{insights.peak === null ? noDictations : formatPeak(insights.peak, language)}</p>
              {insights.peak !== null && <HourBars wordsByHour={insights.wordsByHour} />}
            </div>
          </Section>
          {patterns && (
            <>
              <Section title={t.insights.fillerWords}>
                {settings && (
                  <FillerWordsSection
                    stats={patterns.fillers}
                    list={settings.fillerWords}
                    period={insights.period}
                    onChange={(fillerWords) => saveSettings({ fillerWords })}
                  />
                )}
              </Section>
              <div className="grid grid-cols-2 gap-4">
                <Section title={t.insights.phrases}>
                  <RankedList items={patterns.phrases.map((item) => ({ label: item.phrase, count: item.count }))} testId="phrase-row" empty={empty ? noDictations : t.insights.noPhrases} />
                </Section>
                <Section title={t.insights.topWords}>
                  <RankedList items={patterns.topWords.map((item) => ({ label: item.word, count: item.count }))} testId="top-word-row" empty={empty ? noDictations : t.insights.noTopWords} />
                </Section>
              </div>
              <Section title={t.insights.cleanup}>
                <div className="flex flex-col">
                  <p data-testid="insights-cleanup" className="px-5 py-3 text-sm">
                    {patterns.cleanup.removedPercent === null ? noDictations : t.insights.cleanupRemoved(patterns.cleanup.removedPercent)}
                  </p>
                  {patterns.cleanup.removedWords.length > 0 && (
                    <RankedList items={patterns.cleanup.removedWords.map((item) => ({ label: item.word, count: item.count }))} testId="removed-word-row" empty="" />
                  )}
                </div>
              </Section>
              <Section title={t.insights.sentences}>
                <p data-testid="insights-sentences" className="px-5 py-3 text-sm">
                  {patterns.sentences === null
                    ? empty
                      ? noDictations
                      : t.insights.noPunctuated
                    : t.insights.sentenceSummary(patterns.sentences.averageWords, patterns.sentences.longPercent)}
                </p>
              </Section>
            </>
          )}
        </>
      )}
      {importing && (
        <WisprImportDialog
          preselect="history"
          onClose={() => {
            setImporting(false)
            void refresh()
          }}
        />
      )}
    </div>
  )
}
