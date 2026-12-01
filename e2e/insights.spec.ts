import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { createFakeWisprData } from '../src/main/personalization/fake-wispr-data'

const FAKE_TRANSCRIPT = 'Então tipo eu acho que tipo funciona.'
let app: ElectronApplication

function wisprTimestamp(daysAgo: number): string {
  const iso = new Date(Date.now() - daysAgo * 86_400_000).toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)} +00:00`
}

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function retrySeededDictation(window: Page): Promise<void> {
  await window.getByTestId('history-retry').click()
  await expect(window.getByTestId('history-text')).toHaveText(FAKE_TRANSCRIPT)
}

test.beforeEach(async () => {
  const wisprDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-e2e-wispr-')), 'Wispr Flow')
  createFakeWisprData(wisprDir, [], null, {
    history: [
      { id: 'h1', timestamp: wisprTimestamp(1), status: 'formatted', asrText: 'bom dia pessoal', formattedText: 'Bom dia, pessoal.', duration: 2 },
      { id: 'h2', timestamp: wisprTimestamp(2), status: 'formatted', asrText: 'vamos revisar o projeto hoje', formattedText: 'Vamos revisar o projeto hoje.', duration: 3 }
    ]
  })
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

test.describe('insights', () => {
  test('shows the words and filler words of a dictation', async () => {
    const window = await getMainWindow(app)
    await retrySeededDictation(window)
    await window.getByTestId('nav-insights').click()
    await expect(window.getByTestId('insights-words')).toHaveText('7')
    await expect(window.getByTestId('filler-row').filter({ hasText: 'tipo' }).getByTestId('filler-count')).toHaveText('2')
  })

  test('adds a filler word and counts it', async () => {
    const window = await getMainWindow(app)
    await retrySeededDictation(window)
    await window.getByTestId('nav-insights').click()
    await window.getByTestId('filler-input').fill('acho que')
    await window.getByTestId('filler-add').click()
    await expect(window.getByTestId('filler-row').filter({ hasText: 'acho que' }).getByTestId('filler-count')).toHaveText('1')
  })

  test('imports the Wispr Flow history', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-insights').click()
    await expect(window.getByTestId('insights-words')).toHaveText('0')
    await window.getByTestId('insights-import').click()
    await window.getByTestId('wispr-import-apply').click()
    await expect(window.getByTestId('wispr-import-result')).toHaveText('Imported 0 words, 0 snippets and 2 dictations.')
    await window.getByTestId('wispr-import-close').click()
    await expect(window.getByTestId('insights-words')).toHaveText('8')
  })
})
