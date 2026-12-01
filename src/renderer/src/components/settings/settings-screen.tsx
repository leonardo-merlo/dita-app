import { messageOf } from '@shared/text'
import { useEffect, useState, type JSX } from 'react'
import {
  HOTKEY_PRESET_LABELS,
  INTERFACE_LANGUAGES,
  THEME_PREFERENCES,
  type AppSettings,
  type HotkeyPresetId,
  type InterfaceLanguage,
  type LocalWhisperStatus,
  type SettingsView,
  type ThemePreference
} from '@shared/types'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { PageHeader } from '@renderer/components/layout/page-header'
import { Row, Section } from '@renderer/components/layout/settings-section'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { NativeSelect, type SelectOption } from '@renderer/components/ui/native-select'
import { Switch } from '@renderer/components/ui/switch'
import { usePreferences } from '@renderer/i18n/preferences'
import type { Messages } from '@renderer/i18n/messages'
import { UpdateSection } from './update-section'

const DICTATION_LANGUAGES = ['pt', 'en', 'es']

function hotkeyOptions(t: Messages): SelectOption[] {
  return [
    { value: 'off', label: t.settings.off },
    ...(Object.keys(HOTKEY_PRESET_LABELS) as HotkeyPresetId[]).map((value) => ({ value, label: t.settings.hotkeys[value] }))
  ]
}

function withCurrent(options: SelectOption[], value: string, label: string): SelectOption[] {
  return options.some((option) => option.value === value) ? options : [...options, { value, label }]
}

async function listMicrophones(t: Messages): Promise<SelectOption[]> {
  const devices = await navigator.mediaDevices.enumerateDevices()
  return [
    { value: '', label: t.settings.systemDefault },
    ...devices
      .filter((device) => device.kind === 'audioinput' && device.deviceId !== 'default')
      .map((device) => ({ value: device.deviceId, label: device.label || t.settings.microphone }))
  ]
}

export function SettingsScreen(): JSX.Element {
  const { t, theme, interfaceLanguage, setTheme, setInterfaceLanguage } = usePreferences()
  const [view, setView] = useState<SettingsView | null>(null)
  const [apiKeyDraft, setApiKeyDraft] = useState('')
  const [apiKeyMessage, setApiKeyMessage] = useState<string | null>(null)
  const [microphones, setMicrophones] = useState<SelectOption[]>([])
  const [whisper, setWhisper] = useState<LocalWhisperStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [inputEpoch, setInputEpoch] = useState(0)

  useEffect(() => {
    window.transcriptor.settings.get().then(setView).catch((loadError: unknown) => setError(t.common.couldNotLoadSettings(messageOf(loadError))))
    window.transcriptor.localWhisper.status().then(setWhisper).catch((statusError: unknown) => setError(t.settings.couldNotReadWhisper(messageOf(statusError))))
    listMicrophones(t).then(setMicrophones).catch((micError: unknown) => setError(t.settings.couldNotListMicrophones(messageOf(micError))))
  }, [t])

  useEffect(() => {
    if (!whisper?.installing) return undefined
    const timer = setInterval(() => {
      window.transcriptor.localWhisper.status().then(setWhisper).catch((statusError: unknown) => setError(t.settings.couldNotReadWhisper(messageOf(statusError))))
    }, 2000)
    return () => clearInterval(timer)
  }, [whisper?.installing, t])

  if (!view) {
    return error ? <ErrorBanner message={error} /> : <div />
  }
  const { settings } = view
  const hotkeys = hotkeyOptions(t)
  const languageOptions = DICTATION_LANGUAGES.map((value) => ({ value, label: t.settings.languages[value] ?? value }))
  const themeOptions = THEME_PREFERENCES.map((value) => ({ value, label: value === 'dark' ? t.settings.dark : t.settings.light }))
  const interfaceLanguageOptions = INTERFACE_LANGUAGES.map((value) => ({
    value,
    label: value === 'auto' ? t.settings.automatic : (t.settings.languages[value] ?? value)
  }))

  const update = async (patch: Partial<AppSettings>): Promise<void> => {
    try {
      setView(await window.transcriptor.settings.update(patch))
      setError(null)
    } catch (updateError) {
      setError(t.common.couldNotSave(messageOf(updateError)))
    }
    setInputEpoch((epoch) => epoch + 1)
  }

  const saveApiKey = async (): Promise<void> => {
    try {
      setView(await window.transcriptor.settings.setApiKey(apiKeyDraft))
    } catch (saveError) {
      setApiKeyMessage(t.settings.couldNotSaveKey(messageOf(saveError)))
      return
    }
    setApiKeyDraft('')
    try {
      const result = await window.transcriptor.settings.testApiKey()
      setApiKeyMessage(result.ok ? t.settings.keyWorks : t.settings.keyFailed(result.error ?? t.settings.unknownError))
    } catch (testError) {
      setApiKeyMessage(t.settings.keyFailed(messageOf(testError)))
    }
  }

  const installWhisper = async (): Promise<void> => {
    setWhisper({ installed: false, installing: true, error: null })
    try {
      setWhisper(await window.transcriptor.localWhisper.install())
    } catch (installError) {
      setWhisper({ installed: false, installing: false, error: messageOf(installError) })
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <PageHeader title={t.settings.title} subtitle={t.settings.subtitle} />
      {error && <ErrorBanner message={error} />}

      <Section title={t.settings.appearance}>
        <Row label={t.settings.theme} hint={t.settings.themeHint}>
          <NativeSelect
            label={t.settings.theme}
            testId="settings-theme"
            value={theme}
            options={themeOptions}
            onValueChange={(value) => setTheme(value as ThemePreference)}
          />
        </Row>
        <Row label={t.settings.interfaceLanguage} hint={t.settings.interfaceLanguageHint}>
          <NativeSelect
            label={t.settings.interfaceLanguage}
            testId="settings-interface-language"
            value={interfaceLanguage}
            options={interfaceLanguageOptions}
            onValueChange={(value) => setInterfaceLanguage(value as InterfaceLanguage)}
          />
        </Row>
      </Section>

      <Section title="Groq">
        <Row label={t.settings.apiKey} hint={view.hasApiKey ? t.settings.apiKeySaved : t.settings.apiKeyMissing}>
          <div className="flex min-w-0 items-center gap-2">
            <Input
              data-testid="api-key-input"
              aria-label={t.settings.groqApiKey}
              type="password"
              placeholder="gsk_…"
              value={apiKeyDraft}
              onChange={(event) => {
                setApiKeyDraft(event.target.value)
                setApiKeyMessage(null)
              }}
              className="w-64 min-w-0"
            />
            <Button variant="primary" disabled={apiKeyDraft.trim() === ''} onClick={() => void saveApiKey()}>
              {t.common.save}
            </Button>
          </div>
        </Row>
        {apiKeyMessage && <p className="pb-4 text-xs text-muted">{apiKeyMessage}</p>}
      </Section>

      <Section title={t.settings.triggers}>
        <Row label={t.settings.middleMouse} hint={t.settings.middleMouseHint}>
          <Switch
            label={t.settings.middleMouse}
            checked={settings.middleMouseToggle}
            onCheckedChange={(checked) => void update({ middleMouseToggle: checked })}
          />
        </Row>
        <Row label={t.settings.holdToTalk} hint={t.settings.holdToTalkHint}>
          <NativeSelect
            label={t.settings.holdToTalk}
            value={settings.holdHotkey}
            options={hotkeys}
            onValueChange={(value) => void update({ holdHotkey: value as AppSettings['holdHotkey'] })}
          />
        </Row>
        <Row label={t.settings.toggleHotkey} hint={t.settings.toggleHotkeyHint}>
          <NativeSelect
            label={t.settings.toggleHotkey}
            value={settings.toggleHotkey}
            options={hotkeys}
            onValueChange={(value) => void update({ toggleHotkey: value as AppSettings['toggleHotkey'] })}
          />
        </Row>
      </Section>

      <Section title={t.settings.transcription}>
        <Row label={t.settings.language}>
          <NativeSelect
            label={t.settings.language}
            value={settings.language}
            options={withCurrent(languageOptions, settings.language, settings.language)}
            onValueChange={(value) => void update({ language: value })}
          />
        </Row>
        <Row label={t.settings.microphone}>
          <NativeSelect
            label={t.settings.microphone}
            testId="settings-microphone"
            value={settings.microphoneId}
            options={withCurrent(microphones, settings.microphoneId, t.settings.unavailableMicrophone)}
            onValueChange={(value) => void update({ microphoneId: value })}
          />
        </Row>
        <Row label={t.settings.cleanupModel} hint={t.settings.cleanupModelHint}>
          <Input
            key={`${settings.cleanupModel}-${inputEpoch}`}
            aria-label={t.settings.cleanupModel}
            maxLength={200}
            defaultValue={settings.cleanupModel}
            onBlur={(event) => void update({ cleanupModel: event.target.value.trim() || settings.cleanupModel })}
            className="w-64 min-w-0"
          />
        </Row>
        <Row label={t.settings.transformModel} hint={t.settings.transformModelHint}>
          <Input
            key={`${settings.transformModel}-${inputEpoch}`}
            aria-label={t.settings.transformModel}
            maxLength={200}
            defaultValue={settings.transformModel}
            onBlur={(event) => void update({ transformModel: event.target.value.trim() || settings.transformModel })}
            className="w-64 min-w-0"
          />
        </Row>
        <Row label={t.settings.coachModel} hint={t.settings.coachModelHint}>
          <Input
            key={`${settings.coachModel}-${inputEpoch}`}
            aria-label={t.settings.coachModel}
            maxLength={200}
            defaultValue={settings.coachModel}
            onBlur={(event) => void update({ coachModel: event.target.value.trim() || settings.coachModel })}
            className="w-64 min-w-0"
          />
        </Row>
      </Section>

      <Section title={t.settings.offlineFallback}>
        <Row
          label={t.settings.localWhisper}
          hint={
            whisper?.error
              ? t.settings.installFailed(whisper.error)
              : whisper?.installed
                ? t.settings.whisperInstalled
                : t.settings.whisperDownloadHint
          }
        >
          <Button disabled={!whisper || whisper.installed || whisper.installing} onClick={() => void installWhisper()}>
            {whisper?.installing ? t.settings.downloading : whisper?.installed ? t.settings.installed : t.settings.download}
          </Button>
        </Row>
      </Section>

      <Section title={t.settings.general}>
        <Row label={t.settings.keepAudio} hint={t.settings.keepAudioHint}>
          <div className="flex items-center gap-2">
            <Input
              key={`${settings.retentionDays}-${inputEpoch}`}
              aria-label={t.settings.keepAudioDays}
              type="number"
              min={1}
              max={365}
              defaultValue={settings.retentionDays}
              onBlur={(event) => {
                const days = Math.round(Number(event.target.value))
                if (days >= 1 && days <= 365) void update({ retentionDays: days })
              }}
              className="w-20"
            />
            <span className="text-sm text-muted">{t.settings.days}</span>
          </div>
        </Row>
        <Row label={t.settings.launchOnStartup}>
          <Switch
            label={t.settings.launchOnStartup}
            checked={settings.launchOnStartup}
            onCheckedChange={(checked) => void update({ launchOnStartup: checked })}
          />
        </Row>
      </Section>

      <UpdateSection sourceDir={settings.updateSourceDir} onSourceDirChange={(updateSourceDir) => update({ updateSourceDir })} />
    </div>
  )
}
