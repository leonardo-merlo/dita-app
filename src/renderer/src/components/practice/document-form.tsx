import { useRef, useState, type ChangeEvent, type FormEvent, type JSX } from 'react'
import { isTextDocumentFile, MAX_DOCUMENT, MAX_DOCUMENT_NAME } from '@shared/practice'
import { messageOf } from '@shared/text'
import type { PracticeDocument, PracticeDocumentInput, PracticeSet } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Textarea } from '@renderer/components/ui/textarea'
import { usePreferences } from '@renderer/i18n/preferences'
import { documentCounter, documentTooLong } from '@renderer/lib/format-practice'

interface DocumentFormProps {
  initial?: PracticeDocument
  sets: PracticeSet[]
  onSave: (input: PracticeDocumentInput) => void
  onCancel: () => void
}

export function DocumentForm({ initial, sets, onSave, onCancel }: DocumentFormProps): JSX.Element {
  const { t, language } = usePreferences()
  const [name, setName] = useState(initial?.name ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [setIds, setSetIds] = useState<number[]>(initial?.setIds ?? [])
  const [fileError, setFileError] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const loadRequest = useRef(0)

  const load = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file === undefined) return
    if (!isTextDocumentFile(file.name)) {
      setFileError(t.practice.onlyTextFiles)
      return
    }
    setFileError(null)
    loadRequest.current += 1
    const request = loadRequest.current
    file.text().then(
      (text) => {
        if (request !== loadRequest.current) return
        setContent(text)
        if (text.length > MAX_DOCUMENT) {
          setFileError(documentTooLong(text.length, language))
        }
      },
      (error: unknown) => {
        if (request === loadRequest.current) setFileError(messageOf(error))
      }
    )
  }

  const toggle = (setId: number): void => {
    setSetIds((current) => (current.includes(setId) ? current.filter((id) => id !== setId) : [...current, setId]))
  }

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onSave({ name, content, setIds })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 px-5 py-4 text-sm">
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.practice.name}</span>
        <Input
          data-testid="practice-document-name"
          value={name}
          maxLength={MAX_DOCUMENT_NAME}
          placeholder={t.practice.documentNamePlaceholder}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-muted">{t.practice.text}</span>
        <Textarea data-testid="practice-document-content" value={content} maxLength={MAX_DOCUMENT} aria-describedby="practice-document-counter" onChange={(event) => {
            setContent(event.target.value)
            setFileError(null)
          }} />
      </label>
      <span id="practice-document-counter" data-testid="practice-document-counter" className="-mt-2 text-xs text-muted">
        {documentCounter(content.length, language)}
      </span>
      <div className="flex flex-col gap-2">
        <input ref={fileInput} type="file" accept=".txt,.md" data-testid="practice-document-file" className="hidden" onChange={load} />
        <div>
          <Button data-testid="practice-document-load" onClick={() => fileInput.current?.click()}>
            {t.practice.loadFile}
          </Button>
        </div>
        {fileError && (
          <div data-testid="practice-document-file-error" role="alert">
            <ErrorBanner message={fileError} />
          </div>
        )}
      </div>
      <fieldset className="flex flex-col gap-1">
        <legend className="pb-1 text-muted">{t.practice.setsItFeeds}</legend>
        {sets.length === 0 && <p className="text-xs text-muted">{t.practice.noSets}</p>}
        {sets.map((set) => (
          <label key={set.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              data-testid="practice-document-set"
              className="h-4 w-4 accent-accent"
              checked={setIds.includes(set.id)}
              onChange={() => toggle(set.id)}
            />
            <span>{set.name}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex gap-2">
        <Button type="submit" variant="primary" data-testid="practice-document-save">
          {t.common.save}
        </Button>
        <Button onClick={onCancel}>{t.common.cancel}</Button>
      </div>
    </form>
  )
}
