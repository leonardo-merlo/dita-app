import { messageOf } from '@shared/text'
import { useCallback, useEffect, useState, type FormEvent, type JSX } from 'react'
import type { DictionaryEntry } from '@shared/types'
import { WisprImportDialog } from '@renderer/components/import/wispr-import-dialog'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { matchesQuery } from '@renderer/lib/matches-query'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Card, EmptyState } from '@renderer/components/ui/card'
import { useT } from '@renderer/i18n/preferences'
import { DictionaryRow } from './dictionary-row'

export function DictionaryScreen(): JSX.Element {
  const t = useT()
  const [entries, setEntries] = useState<DictionaryEntry[]>([])
  const [query, setQuery] = useState('')
  const [phrase, setPhrase] = useState('')
  const [replacement, setReplacement] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setEntries(await window.transcriptor.dictionary.list())
      setError(null)
    } catch (listError) {
      setError(messageOf(listError))
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const add = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault()
    setSaving(true)
    setFormError(null)
    try {
      await window.transcriptor.dictionary.create({ phrase, replacement: replacement.trim() === '' ? null : replacement })
      setPhrase('')
      setReplacement('')
      setFormError(null)
      setQuery('')
      await refresh()
    } catch (createError) {
      setFormError(messageOf(createError))
    } finally {
      setSaving(false)
    }
  }

  const visible = entries.filter((entry) => matchesQuery(query, entry.phrase, entry.replacement ?? ''))

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.personalization.dictionaryTitle} subtitle={t.personalization.dictionarySubtitle}>
        <Input
          data-testid="dictionary-search"
          aria-label={t.personalization.searchDictionary}
          placeholder={t.common.search}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="w-48"
        />
        <Button data-testid="wispr-import-open" onClick={() => setImporting(true)}>
          {t.common.importFromWispr}
        </Button>
      </PageHeader>
      {error && <ErrorBanner message={error} />}
      <form onSubmit={(event) => void add(event)} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
        <div className="flex items-center gap-2">
          <Input
            data-testid="dictionary-phrase"
            aria-label={t.personalization.word}
            placeholder={t.personalization.wordPlaceholder}
            value={phrase}
            maxLength={100}
            onChange={(event) => {
              setPhrase(event.target.value)
              setFormError(null)
            }}
            className="flex-1"
          />
          <Input
            data-testid="dictionary-replacement"
            aria-label={t.personalization.replaceWith}
            placeholder={t.common.optionalReplacement}
            value={replacement}
            maxLength={100}
            onChange={(event) => {
              setReplacement(event.target.value)
              setFormError(null)
            }}
            className="flex-1"
          />
          <Button type="submit" variant="primary" data-testid="dictionary-add" disabled={saving || phrase.trim() === ''}>
            {t.common.add}
          </Button>
        </div>
        {formError && (
          <p role="alert" data-testid="dictionary-form-error" className="text-xs text-danger">
            {formError}
          </p>
        )}
      </form>
      {visible.length === 0 ? (
        <EmptyState>{entries.length === 0 ? t.personalization.dictionaryEmpty : t.common.noMatches}</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          {visible.map((entry) => (
            <DictionaryRow key={entry.id} entry={entry} onChanged={refresh} onError={setError} />
          ))}
        </Card>
      )}
      {importing && (
        <WisprImportDialog
          onClose={() => {
            setImporting(false)
            void refresh()
          }}
        />
      )}
    </div>
  )
}
