import { describe, expect, it } from 'vitest'
import { compareVersions, parseLatestRelease, ReleaseUpdater, type LatestRelease, type ReleaseUpdaterDeps } from './release-updater'

const RELEASE: LatestRelease = { version: '0.3.0', installerUrl: 'https://example.test/Dita.Setup.0.3.0.exe' }

function createUpdater(overrides: Partial<ReleaseUpdaterDeps> = {}): { updater: ReleaseUpdater; launched: string[]; quits: number[] } {
  const launched: string[] = []
  const quits: number[] = []
  const updater = new ReleaseUpdater(
    {
      currentVersion: '0.2.2',
      fetchLatest: async () => RELEASE,
      download: async () => 'C:/temp/Dita Setup 0.3.0.exe',
      launchInstaller: (path) => void launched.push(path),
      quit: () => void quits.push(1),
      onChanged: () => undefined,
      ...overrides
    },
    () => new Date('2026-11-18T12:00:00.000Z')
  )
  return { updater, launched, quits }
}

describe('version comparison', () => {
  it('orders numeric parts as numbers', () => {
    expect(compareVersions('0.2.10', '0.2.9')).toBe(1)
  })

  it('ignores a leading v', () => {
    expect(compareVersions('v0.2.2', '0.2.2')).toBe(0)
  })

  it('treats a missing part as zero', () => {
    expect(compareVersions('0.2', '0.2.1')).toBe(-1)
  })
})

describe('latest release parsing', () => {
  it('finds the installer of the latest release', () => {
    const body = { tag_name: 'v0.3.0', assets: [{ name: 'Dita.Setup.0.3.0.exe.blockmap', browser_download_url: 'b' }, { name: 'Dita.Setup.0.3.0.exe', browser_download_url: 'x' }] }
    expect(parseLatestRelease(body)).toEqual({ version: '0.3.0', installerUrl: 'x' })
  })

  it('ignores a release without an installer', () => {
    expect(parseLatestRelease({ tag_name: 'v0.3.0', assets: [] })).toBeNull()
  })

  it('ignores a pre-release', () => {
    expect(parseLatestRelease({ tag_name: 'v0.3.0', prerelease: true, assets: [{ name: 'Dita.Setup.exe', browser_download_url: 'x' }] })).toBeNull()
  })
})

describe('release updater', () => {
  it('reports a newer version as available', async () => {
    expect((await createUpdater().updater.check()).state).toBe('available')
  })

  it('reports up to date when the latest release is not newer', async () => {
    const { updater } = createUpdater({ fetchLatest: async () => ({ ...RELEASE, version: '0.2.2' }) })
    expect((await updater.check()).state).toBe('up-to-date')
  })

  it('reports a failed check', async () => {
    const { updater } = createUpdater({
      fetchLatest: async () => {
        throw new Error('offline')
      }
    })
    expect(await updater.check()).toMatchObject({ state: 'failed', error: 'offline' })
  })

  it('downloads and runs the installer, then quits', async () => {
    const { updater, launched, quits } = createUpdater()
    await updater.check()
    await updater.install()
    expect(launched).toEqual(['C:/temp/Dita Setup 0.3.0.exe'])
    expect(quits).toHaveLength(1)
  })

  it('does not install before a newer version was found', async () => {
    const { updater, launched } = createUpdater()
    await updater.install()
    expect(launched).toEqual([])
  })

  it('stays open when the download fails', async () => {
    const { updater, quits } = createUpdater({
      download: async () => {
        throw new Error('download stopped')
      }
    })
    await updater.check()
    expect((await updater.install()).state).toBe('failed')
    expect(quits).toEqual([])
  })
})
