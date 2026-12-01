import { useState, type JSX } from 'react'
import type { PracticeDocument, PracticeDocumentInput, PracticeSet } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { documentSize, linkedSetsLabel } from '@renderer/lib/format-practice'
import { EmptyState } from '@renderer/components/ui/card'
import { usePreferences } from '@renderer/i18n/preferences'
import { ConfirmDelete } from './confirm-delete'
import { DocumentForm } from './document-form'
import { Section } from './section'
import { usePracticeData } from './use-practice-data'

interface DocumentsData {
  sets: PracticeSet[]
  documents: PracticeDocument[]
}

async function fetchDocuments(): Promise<DocumentsData> {
  const [view, documents] = await Promise.all([window.transcriptor.practice.view(), window.transcriptor.practice.listDocuments()])
  return { sets: view.sets.map((summary) => summary.set), documents }
}

interface DocumentRowProps {
  item: PracticeDocument
  sets: PracticeSet[]
  onEdit: () => void
  onDelete: () => void
}

function DocumentRow({ item, sets, onEdit, onDelete }: DocumentRowProps): JSX.Element {
  const { t, language } = usePreferences()
  return (
    <div data-testid="practice-document-row" className="flex items-center justify-between gap-3 border-b border-border px-5 py-3 text-sm transition-colors last:border-b-0 hover:bg-surface-raised/40">
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{item.name}</span>
        <span data-testid="practice-document-meta" className="text-xs text-muted">
          {documentSize(item.content.length, language)} · {linkedSetsLabel(item.setIds, sets, language)}
        </span>
      </div>
      <Button variant="ghost" data-testid="practice-document-edit" aria-label={t.practice.editDocument(item.name)} onClick={onEdit}>
        {t.common.edit}
      </Button>
      <ConfirmDelete label={t.practice.deleteDocument} testId="practice-document-delete" onConfirm={onDelete} />
    </div>
  )
}

export function DocumentList(): JSX.Element {
  const { t } = usePreferences()
  const { data, error, run } = usePracticeData(fetchDocuments)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)

  const create = (input: PracticeDocumentInput): void => {
    void run(async () => {
      await window.transcriptor.practice.createDocument(input)
      setCreating(false)
    })
  }

  const update = (id: number, input: PracticeDocumentInput): void => {
    void run(async () => {
      await window.transcriptor.practice.updateDocument(id, input)
      setEditingId(null)
    })
  }

  return (
    <>
      <div>
        <Button variant="primary" data-testid="practice-new-document" disabled={creating} onClick={() => setCreating(true)}>
          + {t.practice.newDocument}
        </Button>
      </div>
      {error && (
        <div data-testid="practice-error">
          <ErrorBanner message={error} />
        </div>
      )}
      {creating && data && (
        <Section title={t.practice.newDocument}>
          <DocumentForm sets={data.sets} onSave={create} onCancel={() => setCreating(false)} />
        </Section>
      )}
      {data && data.documents.length === 0 && !creating && (
        <div data-testid="practice-documents-empty">
          <EmptyState>{t.practice.documentsEmpty}</EmptyState>
        </div>
      )}
      {data && data.documents.length > 0 && (
        <Section title={t.practice.documents}>
          <div className="flex flex-col">
            {data.documents.map((item) =>
              editingId === item.id ? (
                <div key={item.id} className="border-b border-border last:border-b-0">
                  <DocumentForm initial={item} sets={data.sets} onSave={(input) => update(item.id, input)} onCancel={() => setEditingId(null)} />
                </div>
              ) : (
                <DocumentRow
                  key={item.id}
                  item={item}
                  sets={data.sets}
                  onEdit={() => setEditingId(item.id)}
                  onDelete={() => void run(() => window.transcriptor.practice.deleteDocument(item.id))}
                />
              )
            )}
          </div>
        </Section>
      )}
    </>
  )
}
