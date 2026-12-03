import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

let app: ElectronApplication
let userData: string

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function launch(extraEnv: Record<string, string> = {}): Promise<Page> {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: { ...process.env, TRANSCRIPTOR_USER_DATA: userData, TRANSCRIPTOR_DISABLE_HOOKS: '1', ...extraEnv }
  })
  return getMainWindow(app)
}

async function quit(): Promise<void> {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
}

test.beforeEach(() => {
  userData = mkdtempSync(join(tmpdir(), 'transcriptor-e2e-'))
})

test.afterEach(async () => {
  await quit()
})

test.describe('updates', () => {
  test('offers to update Dita when the source folder has the code', async () => {
    const window = await launch()
    await window.getByTestId('nav-settings').click()
    await expect(window.getByTestId('update-app')).toBeVisible()
  })

  test('hides the update button for a folder without the code', async () => {
    const window = await launch()
    await window.getByTestId('nav-settings').click()
    await window.getByTestId('update-source-dir').fill(join(userData, 'missing'))
    await window.getByTestId('update-source-dir').blur()
    await expect(window.getByTestId('update-app')).toHaveCount(0)
  })
})

test.describe('published releases', () => {
  test('offers a newer published version in Settings', async () => {
    const window = await launch({ TRANSCRIPTOR_FAKE_RELEASE: '9.9.9' })
    await window.getByTestId('nav-settings').click()
    await window.getByTestId('release-check').click()
    await expect(window.getByTestId('release-install')).toBeVisible()
  })

  test('says the app is up to date when no newer version exists', async () => {
    const window = await launch({ TRANSCRIPTOR_FAKE_RELEASE: '0.0.1' })
    await window.getByTestId('nav-settings').click()
    await window.getByTestId('release-check').click()
    await expect(window.getByText(/You have the latest version/)).toBeVisible()
  })

  test('shows the new version in the sidebar on every screen', async () => {
    const window = await launch({ TRANSCRIPTOR_FAKE_RELEASE: '9.9.9' })
    await window.getByTestId('nav-settings').click()
    await window.getByTestId('release-check').click()
    await window.getByTestId('nav-notetaker').click()
    await expect(window.getByTestId('update-available')).toContainText('9.9.9')
  })
})
