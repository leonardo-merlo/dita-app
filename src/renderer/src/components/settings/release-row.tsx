import type { JSX } from 'react'
import type { ReleaseStatus } from '@shared/types'
import { Row } from '@renderer/components/layout/settings-section'
import { Button } from '@renderer/components/ui/button'
import { usePreferences } from '@renderer/i18n/preferences'
import type { Messages } from '@renderer/i18n/messages'

function releaseHint(status: ReleaseStatus, t: Messages, language: string): string {
  switch (status.state) {
    case 'checking':
      return t.settings.releaseChecking
    case 'up-to-date': {
      const time = status.checkedAt
        ? new Date(status.checkedAt).toLocaleTimeString(language === 'pt' ? 'pt-BR' : 'en-US', { hour: '2-digit', minute: '2-digit' })
        : ''
      return t.settings.releaseUpToDate(time)
    }
    case 'available':
      return t.settings.releaseAvailable(status.latestVersion ?? '')
    case 'downloading':
      return t.settings.releaseDownloading
    case 'installing':
      return t.settings.releaseInstalling
    case 'failed':
      return t.settings.releaseFailed(status.error ?? '')
    default:
      return t.settings.releaseIdle
  }
}

export function ReleaseRow({ status, onCheck, onInstall }: { status: ReleaseStatus; onCheck: () => void; onInstall: () => void }): JSX.Element {
  const { t, language } = usePreferences()
  const busy = status.state === 'checking' || status.state === 'downloading' || status.state === 'installing'
  return (
    <Row label={t.settings.version(status.currentVersion)} hint={releaseHint(status, t, language)}>
      {status.state === 'available' ? (
        <Button data-testid="release-install" onClick={onInstall}>
          {t.settings.installUpdate}
        </Button>
      ) : (
        <Button data-testid="release-check" disabled={busy} onClick={onCheck}>
          {t.settings.checkForUpdates}
        </Button>
      )}
    </Row>
  )
}
