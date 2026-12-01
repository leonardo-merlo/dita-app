// Builds the installer and runs it silently, so the installed Dita is replaced and opened again.
import { spawn, spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const build = spawnSync('npm run dist', { cwd: root, shell: true, stdio: 'inherit' })
if (build.status !== 0) process.exit(build.status ?? 1)

const dist = join(root, 'dist')
const installers = readdirSync(dist)
  .filter((name) => /^Dita Setup .+\.exe$/.test(name))
  .sort((a, b) => statSync(join(dist, b)).mtimeMs - statSync(join(dist, a)).mtimeMs)
if (installers.length === 0) {
  console.error('No "Dita Setup" installer found in dist')
  process.exit(1)
}
const installer = join(dist, installers[0])
console.log(`Installing ${installers[0]} silently. Dita will open when it finishes.`)
spawn(installer, ['/S', '--force-run'], { detached: true, stdio: 'ignore' }).unref()
