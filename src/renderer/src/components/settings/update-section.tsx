import { messageOf } from '@shared/text'
import { useCallback, useEffect, useState, type JSX } from 'react'
import type { ReleaseStatus, UpdateStatus } from '@shared/types'
import { Row, Section } from '@renderer/components/layout/settings-section'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { useT } from '@renderer/i18n/preferences'
import { ReleaseRow } from './release-row'

interface UpdateSectionProps {
  sourceDir: string
  onSourceDirChange: (sourceDir: string) => Promise<void>
}

export function UpdateSection({ sourceDir, onSourceDirChange }: UpdateSectionProps): JSX.Element {
  const t = useT()
  const [status, setStatus] = useState<UpdateStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [release, setRelease] = useState<ReleaseStatus | null>(null)

  const refresh = useCallback((): void => {
    window.transcriptor.update
      .status()
      .then(setStatus)
      .catch((statusError: unknown) => setError(messageOf(statusError)))
  }, [])

  useEffect(() => {
    refresh()
    return window.transcriptor.update.onChanged(refresh)
  }, [refresh])

  useEffect(() => {
    const load = (): void => {
      window.transcriptor.release.status().then(setRelease).catch(() => undefined)
    }
    load()
    return window.transcriptor.release.onChanged(load)
  }, [])

  const runRelease = (action: () => Promise<ReleaseStatus>): void => {
    action()
      .then(setRelease)
      .catch((releaseError: unknown) => setError(messageOf(releaseError)))
  }

  const start = async (): Promise<void> => {
    try {
      setStatus(await window.transcriptor.update.start())
    } catch (startError) {
      setError(messageOf(startError))
    }
  }

  const busy = status?.state === 'building' || status?.state === 'installing'
  const failure = error ?? (status?.state === 'failed' ? status.error : null)
  const hint =
    status?.state === 'building'
      ? t.settings.updateBuilding
      : status?.state === 'installing'
        ? t.settings.updateInstalling
        : failure
          ? t.settings.updateFailed(failure)
          : status && !status.available
            ? t.settings.sourceFolderMissing
            : t.settings.updateHint

  return (
    <Section title={t.settings.updates}>
      {release && (
        <ReleaseRow
          status={release}
          onCheck={() => runRelease(() => window.transcriptor.release.check())}
          onInstall={() => runRelease(() => window.transcriptor.release.install())}
        />
      )}
      {(status?.available || sourceDir !== '') && (
        <>
          <Row label={t.settings.sourceFolder} hint={t.settings.sourceFolderHint}>
            <Input
              key={`${sourceDir}-${status?.sourceDir ?? ''}`}
              data-testid="update-source-dir"
              aria-label={t.settings.sourceFolder}
              maxLength={260}
              defaultValue={sourceDir}
              placeholder={status?.sourceDir}
              onBlur={(event) => {
                const value = event.target.value.trim()
                if (value !== sourceDir) void onSourceDirChange(value).then(refresh)
              }}
              className="w-72 min-w-0"
            />
          </Row>
          <Row label={t.settings.updateFromSource} hint={hint}>
            {status?.available && (
              <Button data-testid="update-app" disabled={busy} onClick={() => void start()}>
                {t.settings.updateApp}
              </Button>
            )}
          </Row>
        </>
      )}
      {status?.state === 'failed' && status.output && (
        <pre className="max-h-40 overflow-auto border-t border-border py-3 font-mono text-xs whitespace-pre-wrap text-muted">{status.output}</pre>
      )}
    </Section>
  )
}
