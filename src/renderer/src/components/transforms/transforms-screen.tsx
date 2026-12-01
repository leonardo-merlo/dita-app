import { messageOf } from '@shared/text'
import { useCallback, useEffect, useState, type FormEvent, type JSX } from 'react'
import type { TransformsView } from '@shared/types'
import { WisprImportDialog } from '@renderer/components/import/wispr-import-dialog'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { Textarea } from '@renderer/components/ui/textarea'
import { parseShortcut, shortcutOptions } from '@renderer/lib/shortcut-options'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Card, EmptyState } from '@renderer/components/ui/card'
import { useT } from '@renderer/i18n/preferences'
import { TransformRow } from './transform-row'

const EMPTY_VIEW: TransformsView = { transforms: [], refusedShortcuts: [], hasApiKey: true }

export function TransformsScreen(): JSX.Element {
  const t = useT()
  const [view, setView] = useState<TransformsView>(EMPTY_VIEW)
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [shortcut, setShortcut] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [saving, setSaving] = useState(false)

  const refresh = useCallback(async (): Promise<void> => {
    try {
      setView(await window.transcriptor.transforms.list())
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
      await window.transcriptor.transforms.create({ name, prompt, shortcut: parseShortcut(shortcut) })
      setName('')
      setPrompt('')
      setShortcut('')
      await refresh()
    } catch (createError) {
      setFormError(messageOf(createError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <PageHeader title={t.transforms.title} subtitle={t.transforms.subtitle}>
        <Button data-testid="wispr-import-open" onClick={() => setImporting(true)}>
          {t.common.importFromWispr}
        </Button>
      </PageHeader>
      {!view.hasApiKey && (
        <p data-testid="transforms-no-key" className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-muted">
          {t.transforms.needsKey}
        </p>
      )}
      {error && <ErrorBanner message={error} />}
      <form onSubmit={(event) => void add(event)} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
        <Input
          data-testid="transform-name-input"
          aria-label={t.transforms.name}
          placeholder={t.transforms.namePlaceholder}
          value={name}
          maxLength={60}
          onChange={(event) => {
            setName(event.target.value)
            setFormError(null)
          }}
        />
        <Textarea
          data-testid="transform-prompt-input"
          aria-label={t.transforms.prompt}
          placeholder={t.transforms.promptPlaceholder}
          value={prompt}
          maxLength={4000}
          onChange={(event) => {
            setPrompt(event.target.value)
            setFormError(null)
          }}
        />
        <div className="flex items-center gap-2">
          <NativeSelect
            label={t.transforms.shortcut}
            testId="transform-shortcut-input"
            value={shortcut}
            options={shortcutOptions(view.transforms, null, t.transforms.none)}
            onValueChange={setShortcut}
          />
          <Button type="submit" variant="primary" data-testid="transform-add" disabled={saving || name.trim() === '' || prompt.trim() === ''}>
            {t.common.add}
          </Button>
          {formError && (
            <p role="alert" data-testid="transform-form-error" className="text-xs text-danger">
              {formError}
            </p>
          )}
        </div>
      </form>
      {view.transforms.length === 0 ? (
        <EmptyState>{t.transforms.empty}</EmptyState>
      ) : (
        <Card className="overflow-hidden">
          {view.transforms.map((transform) => (
            <TransformRow
              key={transform.id}
              transform={transform}
              all={view.transforms}
              refused={transform.shortcut !== null && view.refusedShortcuts.includes(transform.shortcut)}
              onChanged={refresh}
              onError={setError}
            />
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
