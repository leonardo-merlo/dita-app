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

async function launch(): Promise<Page> {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: { ...process.env, TRANSCRIPTOR_USER_DATA: userData, TRANSCRIPTOR_DISABLE_HOOKS: '1' }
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

test.describe('appearance', () => {
  test('starts in the dark theme with the Dita brand', async () => {
    const window = await launch()
    await expect(window.getByTestId('app-brand')).toHaveText('Dita')
    await expect(window.locator('html')).toHaveAttribute('data-theme', 'dark')
  })

  test('groups the sidebar under Dictation and Growth', async () => {
    const window = await launch()
    await expect(window.getByTestId('nav-group-dictationGroup')).toHaveText('Dictation')
    await expect(window.getByTestId('nav-group-growthGroup')).toHaveText('Growth')
  })

  test('orders the sidebar items by group', async () => {
    const window = await launch()
    await expect(window.getByRole('navigation').locator('[data-testid^="nav-"]:not([data-testid^="nav-group-"])')).toHaveText([
      'Dictation',
      'Dictionary',
      'Snippets',
      'Transforms',
      'Transcriber',
      'Insights',
      'Analysis',
      'Practice'
    ])
  })

  test('starts with both sidebar groups expanded', async () => {
    const window = await launch()
    await expect(window.getByTestId('nav-group-dictationGroup')).toHaveAttribute('aria-expanded', 'true')
    await expect(window.getByTestId('nav-group-growthGroup')).toHaveAttribute('aria-expanded', 'true')
  })

  test('hides the items of a collapsed sidebar group', async () => {
    const window = await launch()
    await window.getByTestId('nav-group-growthGroup').click()
    await expect(window.getByTestId('nav-group-growthGroup')).toHaveAttribute('aria-expanded', 'false')
    await expect(window.getByTestId('nav-practice')).toHaveCount(0)
    await expect(window.getByTestId('nav-dictionary')).toBeVisible()
  })

  test('shows the items again when the group is expanded', async () => {
    const window = await launch()
    await window.getByTestId('nav-group-growthGroup').click()
    await window.getByTestId('nav-group-growthGroup').click()
    await expect(window.getByTestId('nav-practice')).toBeVisible()
  })

  test('keeps a collapsed sidebar group collapsed after a reload', async () => {
    const window = await launch()
    await window.getByTestId('nav-group-dictationGroup').click()
    await expect(window.getByTestId('nav-dictionary')).toHaveCount(0)
    await window.reload()
    await expect(window.getByTestId('nav-group-dictationGroup')).toHaveAttribute('aria-expanded', 'false')
    await expect(window.getByTestId('nav-dictionary')).toHaveCount(0)
  })

  test('shows the sidebar group titles in Portuguese', async () => {
    const window = await launch()
    await window.getByTestId('language-pt').click()
    await expect(window.getByTestId('nav-group-dictationGroup')).toHaveText('Ditado')
    await expect(window.getByTestId('nav-group-growthGroup')).toHaveText('Evolução')
  })

  test('switches to Portuguese and the light theme, and keeps both after a restart', async () => {
    let window = await launch()
    await window.getByTestId('language-pt').click()
    await window.getByTestId('theme-light').click()
    await expect(window.getByTestId('nav-dictation')).toHaveText('Ditado')
    await quit()

    window = await launch()
    await expect(window.getByTestId('nav-dictation')).toHaveText('Ditado')
    await expect(window.locator('html')).toHaveAttribute('data-theme', 'light')
  })
})
