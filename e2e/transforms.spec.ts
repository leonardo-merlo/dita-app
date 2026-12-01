import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createFakeWisprData } from '../src/main/personalization/fake-wispr-data'

const FAKE_ANSWER = 'Polished by the fake model.'
let app: ElectronApplication

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

test.beforeEach(async () => {
  const wisprDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-e2e-wispr-')), 'Wispr Flow')
  createFakeWisprData(wisprDir, [], null, {
    polishPromptsJson: JSON.stringify({ polish_prompt_1: { prompt_name: 'Prompt Engineer', prompt: 'Turn this into a prompt.', shortcut: [161, 188] } })
  })
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_FAKE_TRANSFORM: FAKE_ANSWER,
      TRANSCRIPTOR_WISPR_DATA: wisprDir
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('transforms', () => {
  test('starts with Polish on Ctrl+Alt+1', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await expect(window.getByTestId('transform-name')).toHaveText('Polish')
    await expect(window.getByTestId('transform-shortcut')).toHaveText('Ctrl+Alt+1')
  })

  test('tags a transform without a shortcut', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await window.getByTestId('transform-name-input').fill('Prompt Engineer')
    await window.getByTestId('transform-prompt-input').fill('Turn this into a prompt.')
    await window.getByTestId('transform-add').click()
    await expect(window.getByTestId('transform-row').filter({ hasText: 'Prompt Engineer' }).getByTestId('transform-no-shortcut')).toHaveText('No shortcut')
  })

  test('shows no tag on Polish, which has a shortcut', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await expect(window.getByTestId('transform-name')).toHaveText('Polish')
    await expect(window.getByTestId('transform-row').filter({ hasText: 'Polish' }).getByTestId('transform-no-shortcut')).toHaveCount(0)
  })

  test('adds a transform with a shortcut', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await window.getByTestId('transform-name-input').fill('Shorter')
    await window.getByTestId('transform-prompt-input').fill('Make it shorter.')
    await window.getByTestId('transform-shortcut-input').selectOption('2')
    await window.getByTestId('transform-add').click()
    await expect(window.getByTestId('transform-name')).toHaveText(['Polish', 'Shorter'])
  })

  test('tries a transform on sample text', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await window.getByTestId('transform-try-open').click()
    await window.getByTestId('transform-try-input').fill('some rough text')
    await window.getByTestId('transform-try-run').click()
    await expect(window.getByTestId('transform-try-result')).toHaveText(FAKE_ANSWER)
  })

  test('imports a polish prompt from Wispr Flow', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-transforms').click()
    await window.getByTestId('wispr-import-open').click()
    await window.getByTestId('wispr-import-apply').click()
    await expect(window.getByTestId('wispr-import-result')).toHaveText('Imported 0 words, 0 snippets and 1 transform.')
    await window.getByTestId('wispr-import-close').click()
    await expect(window.getByTestId('transform-name')).toHaveText(['Polish', 'Prompt Engineer'])
  })
})
