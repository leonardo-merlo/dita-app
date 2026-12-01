import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'

const NARROW_WIDTH = 820
const LONG_DEVICE_NAME = 'Microphone Array (Realtek High Definition Audio with Intel Smart Sound Technology for Digital Microphones)'

let app: ElectronApplication

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function openNarrowSettings(): Promise<Page> {
  const window = await getMainWindow(app)
  await app.evaluate(({ BrowserWindow }, width) => {
    const main = BrowserWindow.getAllWindows().find((candidate) => candidate.webContents.getURL().includes('index.html'))
    main?.setSize(width, 700)
  }, NARROW_WIDTH)
  await expect.poll(() => window.evaluate(() => globalThis.innerWidth)).toBeLessThanOrEqual(NARROW_WIDTH)
  await window.getByTestId('nav-settings').click()
  await expect(window.getByTestId('settings-microphone')).toBeVisible()
  await window.getByTestId('settings-microphone').evaluate((select, label) => {
    if (!(select instanceof HTMLSelectElement)) return
    select.add(new Option(label, 'e2e-long-device'))
    select.value = 'e2e-long-device'
  }, LONG_DEVICE_NAME)
  return window
}

test.beforeEach(async () => {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: { ...process.env, TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')), TRANSCRIPTOR_DISABLE_HOOKS: '1' }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('settings layout on a narrow window', () => {
  test('does not scroll the settings page sideways', async () => {
    const window = await openNarrowSettings()
    const overflow = await window.getByTestId('main-scroll').evaluate((element) => element.scrollWidth - element.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('keeps the microphone select inside its card', async () => {
    const window = await openNarrowSettings()
    const gap = await window.getByTestId('settings-microphone').evaluate((select) => {
      const card = select.closest('section')?.lastElementChild
      if (!card) return Number.NEGATIVE_INFINITY
      return card.getBoundingClientRect().right - select.getBoundingClientRect().right
    })
    expect(gap).toBeGreaterThanOrEqual(0)
  })
})
