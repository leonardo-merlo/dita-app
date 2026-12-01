import { messageOf } from '@shared/text'
import { useEffect, useState, type JSX } from 'react'
import { NOTETAKER_MAX_MINUTES_OPTIONS, NOTETAKER_SILENCE_STOP_OPTIONS, type AppSettings } from '@shared/types'
import { NativeSelect, type SelectOption } from '@renderer/components/ui/native-select'
import { useT } from '@renderer/i18n/preferences'

type AutoStopKey = 'notetakerSilenceStopMinutes' | 'notetakerMaxMinutes'

interface AutoStopSettingsProps {
  onError: (message: string) => void
}

/** The two limits that make the Transcriber stop by itself: minutes without speech and the longest note. */
export function AutoStopSettings({ onError }: AutoStopSettingsProps): JSX.Element | null {
  const t = useT()
  const [settings, setSettings] = useState<AppSettings | null>(null)

  useEffect(() => {
    window.transcriptor.settings
      .get()
      .then((view) => setSettings(view.settings))
      .catch((loadError: unknown) => onError(t.common.couldNotLoadSettings(messageOf(loadError))))
  }, [onError, t])

  if (!settings) return null

  const options = (values: readonly number[]): SelectOption[] =>
    values.map((minutes) => ({ value: String(minutes), label: minutes === 0 ? t.notetaker.autoStopOff : t.notetaker.minutesLabel(minutes) }))

  const change = async (key: AutoStopKey, value: string): Promise<void> => {
    try {
      const view = await window.transcriptor.settings.update({ [key]: Number(value) })
      setSettings(view.settings)
    } catch (updateError) {
      onError(messageOf(updateError))
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
      <label className="flex items-center gap-2">
        {t.notetaker.stopAfterSilence}
        <NativeSelect
          label={t.notetaker.stopAfterSilence}
          testId="notetaker-silence-stop"
          value={String(settings.notetakerSilenceStopMinutes)}
          options={options(NOTETAKER_SILENCE_STOP_OPTIONS)}
          onValueChange={(value) => void change('notetakerSilenceStopMinutes', value)}
        />
      </label>
      <label className="flex items-center gap-2">
        {t.notetaker.maxLength}
        <NativeSelect
          label={t.notetaker.maxLength}
          testId="notetaker-max-minutes"
          value={String(settings.notetakerMaxMinutes)}
          options={options(NOTETAKER_MAX_MINUTES_OPTIONS)}
          onValueChange={(value) => void change('notetakerMaxMinutes', value)}
        />
      </label>
    </div>
  )
}
