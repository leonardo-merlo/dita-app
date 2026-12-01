import { useEffect, useState, type FormEvent, type JSX } from 'react'
import { MAX_DOCUMENT } from '@shared/practice'
import { messageOf } from '@shared/text'
import type { PracticeDocument } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Textarea } from '@renderer/components/ui/textarea'
import { usePreferences } from '@renderer/i18n/preferences'
import { Section } from './section'

interface SetDocumentEditorProps {
  documentId: number
  onSave: (document: PracticeDocument, content: string) => void
  onCancel: () => void
}

export function SetDocumentEditor({ documentId, onSave, onCancel }: SetDocumentEditorProps): JSX.Element {
  const { t } = usePreferences()
  const [document, setDocument] = useState<PracticeDocument | null>(null)
  const [content, setContent] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    window.transcriptor.practice.listDocuments().then(
      (documents) => {
        if (!active) return
        const found = documents.find((item) => item.id === documentId) ?? null
        setDocument(found)
        setContent(found?.content ?? '')
      },
      (loadError: unknown) => {
        if (active) setError(messageOf(loadError))
      }
    )
    return () => {
      active = false
    }
  }, [documentId])

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (document !== null) onSave(document, content)
  }

  return (
    <Section title={document?.name ?? t.practice.documents}>
      <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-4 text-sm">
        {error && <ErrorBanner message={error} />}
        <Textarea
          data-testid="practice-set-document-content"
          aria-label={t.practice.text}
          className="min-h-40"
          value={content}
          maxLength={MAX_DOCUMENT}
          disabled={document === null}
          onChange={(event) => setContent(event.target.value)}
        />
        <p data-testid="practice-set-document-shared" className="text-xs text-muted">
          {t.practice.sharedDocument}
        </p>
        <div className="flex gap-2">
          <Button type="submit" variant="primary" data-testid="practice-set-document-save" disabled={document === null}>
            {t.common.save}
          </Button>
          <Button onClick={onCancel}>{t.common.cancel}</Button>
        </div>
      </form>
    </Section>
  )
}
