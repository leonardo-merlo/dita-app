import { useEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { messageOf } from '@shared/text'
import type { WisprImportPreview, WisprImportResult } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { formatHistoryDetail, formatHistoryLabel, formatImportResult } from '@renderer/lib/format-import-result'
import { Card } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { ImportItem } from './import-item'

function toggled(set: Set<string>, key: string): Set<string> {
  const next = new Set(set)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  return next
}

function Group({ title, children }: { title: string; children: ReactNode }): JSX.Element {
  return (
    <section className="flex flex-col gap-1">
      <h3 className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">{title}</h3>
      <Card className="overflow-hidden">{children}</Card>
    </section>
  )
}

export function WisprImportDialog({ onClose, preselect = 'all' }: { onClose: () => void; preselect?: 'all' | 'history' }): JSX.Element {
  const { t, language } = usePreferences()
  const [preview, setPreview] = useState<WisprImportPreview | null>(null)
  const [wordKeys, setWordKeys] = useState<Set<string>>(new Set())
  const [snippetKeys, setSnippetKeys] = useState<Set<string>>(new Set())
  const [transformKeys, setTransformKeys] = useState<Set<string>>(new Set())
  const [importStyle, setImportStyle] = useState(false)
  const [importHistory, setImportHistory] = useState(false)
  const [result, setResult] = useState<WisprImportResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLButtonElement>('[data-testid="wispr-import-close"]')?.focus()
  }, [])

  useEffect(() => {
    if (busy) return
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [busy, onClose])

  useEffect(() => {
    window.transcriptor.wisprImport
      .preview()
      .then((loaded) => {
        setPreview(loaded)
        if (loaded.kind !== 'ready') return
        setImportHistory(loaded.history !== null && loaded.history.newCount > 0)
        if (preselect === 'history') return
        setWordKeys(new Set(loaded.words.filter((word) => word.status === 'new').map((word) => word.key)))
        setSnippetKeys(new Set(loaded.snippets.filter((snippet) => snippet.status === 'new').map((snippet) => snippet.key)))
        setTransformKeys(new Set(loaded.transforms.filter((transform) => transform.status === 'new').map((transform) => transform.key)))
        setImportStyle(loaded.style !== null && !loaded.style.isCurrent)
      })
      .catch((previewError: unknown) => setError(messageOf(previewError)))
  }, [preselect])

  const runImport = async (): Promise<void> => {
    setBusy(true)
    try {
      setResult(await window.transcriptor.wisprImport.apply({ wordKeys: [...wordKeys], snippetKeys: [...snippetKeys], transformKeys: [...transformKeys], style: importStyle, history: importHistory }))
      setError(null)
    } catch (applyError) {
      setError(messageOf(applyError))
    } finally {
      setBusy(false)
    }
  }

  const nothingSelected = wordKeys.size === 0 && snippetKeys.size === 0 && transformKeys.size === 0 && !importStyle && !importHistory

  let body: ReactNode = null
  if (preview === null && error === null) body = <p className="text-sm text-muted">{t.importer.reading}</p>
  if (preview?.kind === 'not-found') {
    body = (
      <p data-testid="wispr-import-not-found" className="text-sm text-muted">
        {t.importer.notFound}
      </p>
    )
  } else if (preview?.kind === 'error') {
    body = <ErrorBanner message={preview.message} />
  } else if (result) {
    body = (
      <p data-testid="wispr-import-result" className="text-sm">
        {formatImportResult(result, language)}
      </p>
    )
  } else if (preview?.kind === 'ready' && preview.words.length === 0 && preview.snippets.length === 0 && preview.transforms.length === 0 && preview.style === null && (preview.history === null || preview.history.newCount + preview.history.importedCount + preview.history.skippedCount === 0)) {
    body = <p className="text-sm text-muted">{t.importer.nothing}</p>
  } else if (preview?.kind === 'ready') {
    body = (
      <>
        <p className="text-xs text-muted">{t.importer.closeWisprFirst}</p>
        <Group title={t.importer.words(preview.words.length)}>
          {preview.words.map((word) => (
            <ImportItem
              key={word.key}
              testId="wispr-import-word"
              label={word.replacement === null ? word.phrase : `${word.phrase} → ${word.replacement}`}
              detail={null}
              status={word.status}
              reason={word.reason}
              checked={wordKeys.has(word.key)}
              onToggle={() => setWordKeys((keys) => toggled(keys, word.key))}
            />
          ))}
        </Group>
        <Group title={t.importer.snippets(preview.snippets.length)}>
          {preview.snippets.map((snippet) => (
            <ImportItem
              key={snippet.key}
              testId="wispr-import-snippet"
              label={snippet.trigger}
              detail={snippet.expansion}
              status={snippet.status}
              reason={snippet.reason}
              checked={snippetKeys.has(snippet.key)}
              onToggle={() => setSnippetKeys((keys) => toggled(keys, snippet.key))}
            />
          ))}
        </Group>
        {preview.transforms.length > 0 && (
          <Group title={t.importer.transforms(preview.transforms.length)}>
            {preview.transforms.map((transform) => (
              <ImportItem
                key={transform.key}
                testId="wispr-import-transform"
                label={transform.name === '' ? t.importer.noName : transform.name}
                detail={transform.prompt}
                status={transform.status}
                reason={transform.reason}
                checked={transformKeys.has(transform.key)}
                onToggle={() => setTransformKeys((keys) => toggled(keys, transform.key))}
              />
            ))}
          </Group>
        )}
        {preview.style && (
          <Group title={t.importer.style}>
            <ImportItem
              testId="wispr-import-style"
              label={t.importer.useStyle(t.personalization.styleLabels[preview.style.value])}
              detail={t.importer.styleDetail}
              status={preview.style.isCurrent ? 'exists' : 'new'}
              reason={null}
              checked={importStyle}
              onToggle={() => setImportStyle((value) => !value)}
            />
          </Group>
        )}
        {preview.history !== null && preview.history.newCount + preview.history.importedCount + preview.history.skippedCount > 0 && (
          <Group title={t.importer.history}>
            <ImportItem
              testId="wispr-import-history"
              label={formatHistoryLabel(preview.history, language)}
              detail={formatHistoryDetail(preview.history, language)}
              status={preview.history.newCount > 0 ? 'new' : 'exists'}
              reason={null}
              checked={importHistory}
              onToggle={() => setImportHistory((value) => !value)}
            />
          </Group>
        )}
      </>
    )
  }

  const canImport = preview?.kind === 'ready' && result === null
  return (
    <div className="fixed inset-0 z-10 flex items-center justify-center bg-black/60 px-6 backdrop-blur-sm">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="wispr-import-title"
        className="flex max-h-[80vh] w-full max-w-xl flex-col gap-4 overflow-y-auto rounded-2xl border border-border bg-background p-6 shadow-2xl"
      >
        <h2 id="wispr-import-title" className="text-lg font-semibold">
          {t.importer.title}
        </h2>
        {error && <ErrorBanner message={error} />}
        {body}
        <div className="flex justify-end gap-2">
          <Button data-testid="wispr-import-close" variant="ghost" disabled={busy} onClick={onClose}>
            {canImport ? t.common.cancel : t.common.close}
          </Button>
          {canImport && (
            <Button data-testid="wispr-import-apply" variant="primary" disabled={busy || nothingSelected} onClick={() => void runImport()}>
              {busy ? t.importer.importing : t.importer.importSelected}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
