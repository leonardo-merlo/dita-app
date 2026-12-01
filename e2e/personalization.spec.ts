import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createFakeWisprData } from '../src/main/personalization/fake-wispr-data'

const FAKE_TRANSCRIPT = 'send it to my email address using supabase'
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
  createFakeWisprData(
    wisprDir,
    [
      { id: 'w1', phrase: 'Claude', replacement: null, isSnippet: false },
      { id: 's1', phrase: 'Plan First', replacement: 'Organize these thoughts.', isSnippet: true }
    ],
    'veryCasual'
  )
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_E2E_SEED: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: FAKE_TRANSCRIPT,
      TRANSCRIPTOR_WISPR_DATA: wisprDir
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('personalization', () => {
  test('applies a new word and snippet when retrying a dictation', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-dictionary').click()
    await window.getByTestId('dictionary-phrase').fill('Supabase')
    await window.getByTestId('dictionary-add').click()
    await expect(window.getByTestId('dictionary-phrase-text')).toHaveText('Supabase')
    await window.getByTestId('nav-snippets').click()
    await window.getByTestId('snippet-trigger').fill('my email address')
    await window.getByTestId('snippet-expansion').fill('alex@example.com')
    await window.getByTestId('snippet-add').click()
    await expect(window.getByTestId('snippet-trigger-text')).toHaveText('my email address')
    await window.getByTestId('nav-dictation').click()
    await window.getByTestId('history-retry').click()
    await expect(window.getByTestId('history-text')).toHaveText('send it to alex@example.com using Supabase')
  })

  test('imports words and snippets from Wispr Flow', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-dictionary').click()
    await window.getByTestId('wispr-import-open').click()
    await window.getByTestId('wispr-import-apply').click()
    await expect(window.getByTestId('wispr-import-result')).toHaveText('Imported 1 word, 1 snippet and your style.')
    await window.getByTestId('wispr-import-close').click()
    await expect(window.getByTestId('dictionary-phrase-text')).toHaveText('Claude')
  })

  test('imports the style from Wispr Flow', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-snippets').click()
    await window.getByTestId('wispr-import-open').click()
    await window.getByTestId('wispr-import-apply').click()
    await window.getByTestId('wispr-import-close').click()
    await window.getByTestId('nav-dictation').click()
    await expect(window.getByTestId('style-veryCasual')).toBeChecked()
  })

  test('keeps the As spoken style after a reload', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-dictation').click()
    await window.getByTestId('style-raw').click()
    await window.reload()
    await expect(window.getByTestId('style-raw')).toBeChecked()
  })
})
