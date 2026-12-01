import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

const TRANSCRIPT = 'this should never be saved'
let app: ElectronApplication

async function findWindow(application: ElectronApplication, page: string): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes(page))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`${page} window not found`)
}

async function cancelDictation(application: ElectronApplication): Promise<void> {
  await application.evaluate(async () => {
    const hook = (globalThis as unknown as { transcriptorE2E: { cancel: () => Promise<void> } }).transcriptorE2E
    await hook.cancel()
  })
}

test.beforeEach(async () => {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: TRANSCRIPT,
      TRANSCRIPTOR_FAKE_RECORDER: '1'
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('cancel dictation', () => {
  test('shows Cancelled in the pill', async () => {
    const overlay = await findWindow(app, 'overlay.html')
    await overlay.waitForLoadState('load')
    await expect(async () => {
      await cancelDictation(app)
      await expect(overlay.getByTestId('overlay-cancelled')).toHaveText('Cancelled', { timeout: 900 })
    }).toPass({ timeout: 10_000 })
  })

  test('saves nothing to the history', async () => {
    const main = await findWindow(app, 'index.html')
    await cancelDictation(app)
    const records = await main.evaluate(() => {
      const api = (globalThis as unknown as { transcriptor: { history: { list: (query: string) => Promise<unknown[]> } } }).transcriptor
      return api.history.list('')
    })
    expect(records).toHaveLength(0)
  })
})
