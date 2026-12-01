import { describe, expect, it } from 'vitest'
import { SelfUpdater, type BuildProcess, type UpdaterDeps } from './self-updater'

interface Harness {
  updater: SelfUpdater
  finish: (code: number | null) => void
  print: (text: string) => void
  launched: string[]
  quits: number[]
}

function createHarness(options: { files?: string[]; dist?: { name: string; modifiedMs: number }[]; buildError?: Error } = {}): Harness {
  const files = new Set(options.files ?? ['C:/src/package.json', 'C:/src/dist'])
  let exit: (code: number | null) => void = () => undefined
  let output: (chunk: string) => void = () => undefined
  const launched: string[] = []
  const quits: number[] = []
  const build: BuildProcess = {
    onOutput: (callback) => (output = callback),
    onExit: (callback) => (exit = callback)
  }
  const deps: UpdaterDeps = {
    getSourceDir: () => 'C:/src',
    exists: (path) => files.has(path),
    listDir: () => options.dist ?? [{ name: 'Dita Setup 0.2.0.exe', modifiedMs: 2 }],
    join: (...parts) => parts.join('/'),
    runBuild: () => {
      if (options.buildError) throw options.buildError
      return build
    },
    launchInstaller: (path) => void launched.push(path),
    quit: () => void quits.push(1),
    onChanged: () => undefined
  }
  return { updater: new SelfUpdater(deps), finish: (code) => exit(code), print: (text) => output(text), launched, quits }
}

describe('self updater', () => {
  it('is available when the source folder has a package.json', () => {
    expect(createHarness().updater.status().available).toBe(true)
  })

  it('is not available without the source code', () => {
    expect(createHarness({ files: [] }).updater.status().available).toBe(false)
  })

  it('reports building while npm run dist runs', () => {
    expect(createHarness().updater.start().state).toBe('building')
  })

  it('runs the newest installer after a successful build', () => {
    const harness = createHarness({
      dist: [
        { name: 'Dita Setup 0.1.0.exe', modifiedMs: 1 },
        { name: 'Dita Setup 0.2.0.exe', modifiedMs: 5 },
        { name: 'Transcriptor Setup 0.1.0.exe', modifiedMs: 9 }
      ]
    })
    harness.updater.start()
    harness.finish(0)
    expect(harness.launched).toEqual(['C:/src/dist/Dita Setup 0.2.0.exe'])
  })

  it('quits after launching the installer', () => {
    const harness = createHarness()
    harness.updater.start()
    harness.finish(0)
    expect(harness.quits).toHaveLength(1)
  })

  it('fails without installing when the build fails', () => {
    const harness = createHarness()
    harness.updater.start()
    harness.finish(1)
    expect(harness.updater.status()).toMatchObject({ state: 'failed', error: 'The build stopped with exit code 1' })
  })

  it('fails when the build leaves no installer', () => {
    const harness = createHarness({ dist: [] })
    harness.updater.start()
    harness.finish(0)
    expect(harness.updater.status().state).toBe('failed')
  })

  it('fails when npm cannot be started', () => {
    expect(createHarness({ buildError: new Error('spawn npm ENOENT') }).updater.start().error).toBe('spawn npm ENOENT')
  })

  it('keeps only the last lines of the build output', () => {
    const harness = createHarness()
    harness.updater.start()
    harness.print(Array.from({ length: 30 }, (_, index) => `line ${index}`).join('\n'))
    expect(harness.updater.status().output.split('\n')).toHaveLength(12)
  })
})
