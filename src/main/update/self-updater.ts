import type { UpdateStatus } from '@shared/types'

export const OUTPUT_TAIL_LINES = 12
export const INSTALLER_PATTERN = /^Dita Setup .+\.exe$/

export interface BuildProcess {
  onOutput(callback: (chunk: string) => void): void
  onExit(callback: (code: number | null) => void): void
}

export interface UpdaterDeps {
  getSourceDir: () => string
  exists: (path: string) => boolean
  listDir: (path: string) => { name: string; modifiedMs: number }[]
  join: (...parts: string[]) => string
  runBuild: (sourceDir: string) => BuildProcess
  launchInstaller: (installerPath: string) => void
  quit: () => void
  onChanged: () => void
}

/** Builds the installer from the source folder with `npm run dist`, runs it silently and quits so it can replace the app. */
export class SelfUpdater {
  private state: UpdateStatus['state'] = 'idle'
  private error: string | null = null
  private output: string[] = []

  constructor(private readonly deps: UpdaterDeps) {}

  status(): UpdateStatus {
    const sourceDir = this.deps.getSourceDir()
    return {
      sourceDir,
      available: this.deps.exists(this.deps.join(sourceDir, 'package.json')),
      state: this.state,
      error: this.error,
      output: this.output.join('\n')
    }
  }

  start(): UpdateStatus {
    if (this.state === 'building' || this.state === 'installing') return this.status()
    const sourceDir = this.deps.getSourceDir()
    if (!this.deps.exists(this.deps.join(sourceDir, 'package.json'))) {
      return this.fail(`No Dita source code found in ${sourceDir}`)
    }
    this.state = 'building'
    this.error = null
    this.output = []
    let build: BuildProcess
    try {
      build = this.deps.runBuild(sourceDir)
    } catch (error) {
      return this.fail(error instanceof Error ? error.message : String(error))
    }
    build.onOutput((chunk) => this.appendOutput(chunk))
    build.onExit((code) => this.finishBuild(sourceDir, code))
    this.deps.onChanged()
    return this.status()
  }

  private finishBuild(sourceDir: string, code: number | null): void {
    if (code !== 0) {
      this.fail(`The build stopped with exit code ${code ?? 'unknown'}`)
      return
    }
    const installer = this.newestInstaller(this.deps.join(sourceDir, 'dist'))
    if (!installer) {
      this.fail('The build finished but no "Dita Setup" installer was found in dist')
      return
    }
    this.state = 'installing'
    this.deps.onChanged()
    try {
      this.deps.launchInstaller(installer)
    } catch (error) {
      this.fail(error instanceof Error ? error.message : String(error))
      return
    }
    this.deps.quit()
  }

  private newestInstaller(distDir: string): string | null {
    if (!this.deps.exists(distDir)) return null
    const candidates = this.deps
      .listDir(distDir)
      .filter((file) => INSTALLER_PATTERN.test(file.name))
      .sort((a, b) => b.modifiedMs - a.modifiedMs)
    const newest = candidates[0]
    return newest ? this.deps.join(distDir, newest.name) : null
  }

  private appendOutput(chunk: string): void {
    const lines = chunk.split(/\r?\n/).filter((line) => line.trim().length > 0)
    this.output = [...this.output, ...lines].slice(-OUTPUT_TAIL_LINES)
    this.deps.onChanged()
  }

  private fail(message: string): UpdateStatus {
    this.state = 'failed'
    this.error = message
    this.deps.onChanged()
    return this.status()
  }
}
