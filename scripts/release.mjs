// Builds the installer for the version in package.json and publishes it as a GitHub release in the public
// releases repository, where installed copies of Dita look for updates. Needs the GitHub CLI (gh) logged in.
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const RELEASES_REPO = 'leonardo-merlo/dita-releases'
const root = join(import.meta.dirname, '..')
const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const tag = `v${version}`

const run = (command, args) => spawnSync(command, args, { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' })

const existing = spawnSync('gh', ['release', 'view', tag, '--repo', RELEASES_REPO], { cwd: root, stdio: 'ignore' })
if (existing.status === 0) {
  console.error(`${tag} is already published. Raise the version in package.json first.`)
  process.exit(1)
}

const build = run('npm', ['run', 'dist'])
if (build.status !== 0) process.exit(build.status ?? 1)

const installer = join(root, 'dist', `Dita Setup ${version}.exe`)
if (!existsSync(installer)) {
  console.error(`Installer not found: ${installer}`)
  process.exit(1)
}

const notes = process.argv.slice(2).join(' ') || `Dita ${version}`
const publish = spawnSync('gh', ['release', 'create', tag, installer, '--repo', RELEASES_REPO, '--title', `Dita ${version}`, '--notes', notes], {
  cwd: root,
  stdio: 'inherit'
})
if (publish.status !== 0) process.exit(publish.status ?? 1)
console.log(`Published ${tag}. Installed copies of Dita will offer it within 6 hours, or at once from Settings → Updates.`)
