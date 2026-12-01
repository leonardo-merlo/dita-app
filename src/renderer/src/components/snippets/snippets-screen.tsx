import { messageOf } from '@shared/text'
import { useCallback, useEffect, useState, type FormEvent, type JSX } from 'react'
import type { Snippet } from '@shared/types'
import { WisprImportDialog } from '@renderer/components/import/wispr-import-dialog'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { matchesQuery } from '@renderer/lib/matches-query'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Card, EmptyState } from '@renderer/components/ui/card'
import { useT } from '@renderer/i18n/preferences'
import { SnippetRow } from './snippet-row'

export function SnippetsScreen(): JSX.Element {
  const t = useT()
  const [snippets, setSnippets] = useState<Snippet[]>([])
  const [query, setQuery] = useState('')
  const [trigger, setTrigger] = useState('')
  const [expansion, setExpansion] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setSnippets(await window.transcriptor.snippets.list())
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
      await window.transcriptor.snippets.create({ trigger, expansion })
      setTrigger('')
      setExpansion('')
      setFormError(null)
      setQuery('')
      await refresh()
    } catch (createError) {
      setFormError(messageOf(createError))
    } finally {
      setSaving(false)
    }
  }

  const visible = snippets.filter((snippet) => matchesQuery(query, snippet.trigger, snippet.expansion))

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.personalization.snippetsTitle} subtitle={t.personalization.snippetsSubtitle}>
        <Input
          data-testid="snippet-search"
          aria-label={t.personalization.searchSnippets}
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
        <Input
          data-testid="snippet-trigger"
          aria-label={t.personalization.trigger}
          placeholder={t.personalization.triggerPlaceholder}
          value={trigger}
          maxLength={100}
          onChange={(event) => {
            setTrigger(event.target.value)
            setFormError(null)
          }}
        />
        <Textarea
          data-testid="snippet-expansion"
          aria-label={t.personalization.expansion}
          placeholder={t.personalization.expansionPlaceholder}
          value={expansion}
          maxLength={2000}
          onChange={(event) => {
            setExpansion(event.target.value)
            setFormError(null)
          }}
        />
        <div className="flex items-center gap-2">
          <Button
            type="submit"
            variant="primary"
            data-testid="snippet-add"
            disabled={saving || trigger.trim() === '' || expansion.trim() === ''}
          >
            {t.common.add}
          </Button>
          {formError && (
            <p role="alert" data-testid="snippet-form-error" className="text-xs text-danger">
              {formError}
            </p>
          )}
        </div>
      </form>
      {visible.length === 0 ? (
        <EmptyState>{snippets.length === 0 ? t.personalization.snippetsEmpty : t.common.noMatches}</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          {visible.map((snippet) => (
            <SnippetRow key={snippet.id} snippet={snippet} onChanged={refresh} onError={setError} />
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
