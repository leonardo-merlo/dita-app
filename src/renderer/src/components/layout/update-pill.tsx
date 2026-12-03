import { useEffect, useState, type JSX } from 'react'
import type { ReleaseStatus } from '@shared/types'
import { useT } from '@renderer/i18n/preferences'

const SHOWN_STATES: ReadonlyArray<ReleaseStatus['state']> = ['available', 'downloading', 'installing']

/** Sits above the theme and language toggles while a newer published version is waiting to be installed. */
export function UpdatePill(): JSX.Element | null {
  const t = useT()
  const [status, setStatus] = useState<ReleaseStatus | null>(null)

  useEffect(() => {
    let mounted = true
    const load = (): void => {
      window.transcriptor.release
        .status()
        .then((next) => {
          if (mounted) setStatus(next)
        })
        .catch(() => undefined)
    }
    load()
    const unsubscribe = window.transcriptor.release.onChanged(load)
    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  if (!status || !SHOWN_STATES.includes(status.state) || !status.latestVersion) return null
  const busy = status.state !== 'available'
  const buttonLabel = status.state === 'downloading' ? t.nav.updateDownloading : status.state === 'installing' ? t.nav.updateInstalling : t.nav.updateNow
  return (
    <div data-testid="update-available" className="mx-1 flex flex-col gap-2 rounded-xl border border-accent/40 bg-accent/10 p-3">
      <div className="flex items-start gap-2">
        <span className="mt-1.5 size-2 shrink-0 animate-pulse rounded-full bg-accent" aria-hidden="true" />
        <div className="flex flex-col">
          <span className="text-sm font-semibold text-foreground">{t.nav.updateAvailable}</span>
          <span className="text-xs text-muted">{t.nav.updateVersion(status.latestVersion)}</span>
        </div>
      </div>
      <button
        type="button"
        data-testid="update-available-install"
        disabled={busy}
        onClick={() => void window.transcriptor.release.install()}
        className="h-8 rounded-lg bg-accent text-xs font-semibold text-on-accent transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-60"
      >
        {buttonLabel}
      </button>
    </div>
  )
}
