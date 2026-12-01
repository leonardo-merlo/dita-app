import { messageOf } from '@shared/text'
import { useEffect, useState, type JSX } from 'react'
import { WRITING_STYLES, type AppSettings, type SettingsView } from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { Card, SectionLabel } from '@renderer/components/ui/card'
import { useT } from '@renderer/i18n/preferences'
import type { StyleChoice } from '@renderer/i18n/messages/personalization'
import { cn } from '@renderer/lib/cn'

const CHOICES: StyleChoice[] = ['raw', ...WRITING_STYLES]

// "raw" is not a stored style: it means the AI cleanup is off, so the text is pasted as Whisper heard it.
function choiceOf(settings: AppSettings): StyleChoice {
  return settings.cleanupEnabled ? settings.style : 'raw'
}

function patchFor(choice: StyleChoice): Partial<AppSettings> {
  return choice === 'raw' ? { cleanupEnabled: false } : { style: choice, cleanupEnabled: true }
}

export function StylePicker(): JSX.Element | null {
  const t = useT()
  const [view, setView] = useState<SettingsView | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    window.transcriptor.settings
      .get()
      .then(setView)
      .catch((loadError: unknown) => setError(t.common.couldNotLoadSettings(messageOf(loadError))))
  }, [])

  if (!view) return error ? <ErrorBanner message={error} /> : null

  const current = choiceOf(view.settings)

  const choose = async (choice: StyleChoice): Promise<void> => {
    setSaving(true)
    try {
      setView(await window.transcriptor.settings.update(patchFor(choice)))
      setError(null)
    } catch (updateError) {
      setError(t.common.couldNotSave(messageOf(updateError)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>{t.personalization.writingStyle}</SectionLabel>
      <Card className="flex flex-col gap-3 px-5 py-4">
        <div role="radiogroup" aria-label={t.personalization.writingStyle} className="flex flex-wrap gap-2">
          {CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              role="radio"
              aria-checked={current === choice}
              data-testid={`style-${choice}`}
              disabled={saving}
              onClick={() => void choose(choice)}
              className={cn(
                'h-8 rounded-lg border px-4 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:opacity-60',
                current === choice ? 'border-accent bg-accent text-on-accent' : 'border-border text-muted hover:text-foreground'
              )}
            >
              {t.personalization.styleLabels[choice]}
            </button>
          ))}
        </div>
        <p data-testid="style-example" className="text-xs text-muted">
          {t.personalization.styleExamples[current]}
        </p>
      </Card>
      {error && <ErrorBanner message={error} />}
    </section>
  )
}
