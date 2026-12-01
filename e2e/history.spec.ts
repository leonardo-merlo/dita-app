import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

const FAKE_TRANSCRIPT = 'hello from the fake transcriber'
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
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_E2E_SEED: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: FAKE_TRANSCRIPT
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('dictation history', () => {
  test('shows a failed dictation with a retry prompt', async () => {
    const window = await getMainWindow(app)
    await expect(window.getByTestId('history-retry')).toContainText('Retry your 0:14 transcription')
  })

  test('replaces the retry prompt with the transcript after retry', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('history-retry').click()
    await expect(window.getByTestId('history-text')).toHaveText(FAKE_TRANSCRIPT)
  })
})
