import type { ReleaseStatus } from '@shared/types'

export const RELEASES_REPO = 'leonardo-merlo/dita-releases'
export const RELEASES_URL = `https://github.com/${RELEASES_REPO}/releases`

export interface LatestRelease {
  version: string
  installerUrl: string
}

export interface ReleaseUpdaterDeps {
  currentVersion: string
  fetchLatest: () => Promise<LatestRelease | null>
  download: (url: string) => Promise<string>
  launchInstaller: (installerPath: string) => void
  quit: () => void
  onChanged: () => void
}

/** Compares dotted versions ("0.2.10" > "0.2.9"); a leading "v" is ignored. */
export function compareVersions(a: string, b: string): number {
  const parts = (version: string): number[] => version.replace(/^v/i, '').split('.').map((part) => Number.parseInt(part, 10) || 0)
  const left = parts(a)
  const right = parts(b)
  for (let index = 0; index < Math.max(left.length, right.length); index++) {
    const difference = (left[index] ?? 0) - (right[index] ?? 0)
    if (difference !== 0) return Math.sign(difference)
  }
  return 0
}

interface GithubRelease {
  tag_name?: unknown
  draft?: unknown
  prerelease?: unknown
  assets?: unknown
}

/** Reads the GitHub "latest release" API answer and finds its Windows installer. */
export function parseLatestRelease(body: unknown): LatestRelease | null {
  if (typeof body !== 'object' || body === null) return null
  const release = body as GithubRelease
  if (typeof release.tag_name !== 'string' || release.draft === true || release.prerelease === true) return null
  if (!Array.isArray(release.assets)) return null
  for (const asset of release.assets as unknown[]) {
    if (typeof asset !== 'object' || asset === null) continue
    const { name, browser_download_url: url } = asset as { name?: unknown; browser_download_url?: unknown }
    if (typeof name === 'string' && typeof url === 'string' && /setup.*\.exe$/i.test(name)) {
      return { version: release.tag_name.replace(/^v/i, ''), installerUrl: url }
    }
  }
  return null
}

/** Checks the public releases repository and installs a newer Dita silently. */
export class ReleaseUpdater {
  private state: ReleaseStatus['state'] = 'idle'
  private latest: LatestRelease | null = null
  private error: string | null = null
  private checkedAt: string | null = null

  constructor(
    private readonly deps: ReleaseUpdaterDeps,
    private readonly now: () => Date = () => new Date()
  ) {}

  status(): ReleaseStatus {
    return {
      currentVersion: this.deps.currentVersion,
      latestVersion: this.latest?.version ?? null,
      state: this.state,
      error: this.error,
      checkedAt: this.checkedAt
    }
  }

  async check(): Promise<ReleaseStatus> {
    if (this.state === 'checking' || this.state === 'downloading' || this.state === 'installing') return this.status()
    this.set('checking')
    try {
      const latest = await this.deps.fetchLatest()
      this.checkedAt = this.now().toISOString()
      this.latest = latest
      this.error = null
      this.set(latest && compareVersions(latest.version, this.deps.currentVersion) > 0 ? 'available' : 'up-to-date')
    } catch (error) {
      this.fail(error)
    }
    return this.status()
  }

  async install(): Promise<ReleaseStatus> {
    const latest = this.latest
    if (this.state !== 'available' || !latest) return this.status()
    this.set('downloading')
    let installer: string
    try {
      installer = await this.deps.download(latest.installerUrl)
    } catch (error) {
      this.fail(error)
      return this.status()
    }
    this.set('installing')
    try {
      this.deps.launchInstaller(installer)
    } catch (error) {
      this.fail(error)
      return this.status()
    }
    this.deps.quit()
    return this.status()
  }

  private set(state: ReleaseStatus['state']): void {
    this.state = state
    this.deps.onChanged()
  }

  private fail(error: unknown): void {
    this.error = error instanceof Error ? error.message : String(error)
    this.set('failed')
  }
}
