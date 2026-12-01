import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { FAKE_NOTE_SEGMENTS, FAKE_NOTE_SUMMARY, FAKE_NOTE_TITLE } from '../src/main/notes/fake-notetaker'

let app: ElectronApplication

async function findWindow(application: ElectronApplication, page: string): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes(page))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error(`${page} window not found`)
}

async function startNotetaker(main: Page): Promise<Page> {
  await main.getByTestId('nav-notetaker').click()
  await main.getByTestId('notetaker-start').click()
  const side = await findWindow(app, 'notetaker.html')
  await expect(side.getByTestId('notetaker-segment')).toHaveCount(FAKE_NOTE_SEGMENTS.length)
  return side
}

async function isSideWindowVisible(): Promise<boolean> {
  return app.evaluate(({ BrowserWindow }) => {
    const side = BrowserWindow.getAllWindows().find((window) => window.webContents.getURL().includes('notetaker.html'))
    return side?.isVisible() ?? false
  })
}

async function recordNote(main: Page): Promise<Page> {
  const side = await startNotetaker(main)
  await side.getByTestId('notetaker-stop').click()
  await expect(side.getByTestId('notetaker-title')).toHaveText(FAKE_NOTE_TITLE)
  return side
}

test.beforeEach(async () => {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_FAKE_NOTETAKER: '1'
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('notetaker', () => {
  test('shows the speaker-labelled transcript in the side window while recording', async () => {
    const side = await startNotetaker(await findWindow(app, 'index.html'))
    await expect(side.getByTestId('notetaker-segment').first()).toContainText(FAKE_NOTE_SEGMENTS[0]?.text ?? '')
    await expect(side.getByTestId('notetaker-segment').nth(1)).toContainText('Others')
  })

  test('pauses and resumes the recording', async () => {
    const side = await startNotetaker(await findWindow(app, 'index.html'))
    await side.getByTestId('notetaker-pause').click()
    await side.getByTestId('notetaker-resume').click()
    await expect(side.getByTestId('notetaker-pause')).toBeVisible()
  })

  test('goes back to the main window while the recording keeps going', async () => {
    const main = await findWindow(app, 'index.html')
    await main.getByTestId('nav-dictation').click()
    const side = await startNotetaker(main)
    await side.getByTestId('notetaker-back').click()
    await expect(main.getByTestId('nav-notetaker')).toHaveAttribute('aria-current', 'page')
    await expect(main.getByTestId('notetaker-active')).toBeVisible()
  })

  test('hides the side window when going back while the recording keeps going', async () => {
    const main = await findWindow(app, 'index.html')
    const side = await startNotetaker(main)
    await side.getByTestId('notetaker-back').click()
    await expect.poll(isSideWindowVisible).toBe(false)
    await expect(main.getByTestId('notetaker-active')).toBeVisible()
  })

  test('shows the hidden side window again with the transcript continuing', async () => {
    const main = await findWindow(app, 'index.html')
    const side = await startNotetaker(main)
    await side.getByTestId('notetaker-back').click()
    await expect.poll(isSideWindowVisible).toBe(false)
    await main.getByTestId('notetaker-start').click()
    await expect.poll(isSideWindowVisible).toBe(true)
    await expect(side.getByTestId('notetaker-segment')).toHaveCount(FAKE_NOTE_SEGMENTS.length)
  })

  test('keeps recording after the side window is shown again', async () => {
    const main = await findWindow(app, 'index.html')
    const side = await startNotetaker(main)
    await side.getByTestId('notetaker-back').click()
    await main.getByTestId('notetaker-start').click()
    await expect(side.getByTestId('notetaker-stop')).toBeVisible()
  })

  test('summarizes from the side window only when asked', async () => {
    const side = await startNotetaker(await findWindow(app, 'index.html'))
    await side.getByTestId('notetaker-tab-summary').click()
    await side.getByTestId('notetaker-generate-summary').click()
    await expect(side.getByTestId('notetaker-summary')).toHaveText(FAKE_NOTE_SUMMARY.summary)
  })

  test('lists the stopped note with its generated title', async () => {
    const main = await findWindow(app, 'index.html')
    await recordNote(main)
    await expect(main.getByTestId('note-row-title')).toHaveText(FAKE_NOTE_TITLE)
  })

  test('opens a note and generates its summary', async () => {
    const main = await findWindow(app, 'index.html')
    await recordNote(main)
    await main.getByTestId('note-row').click()
    await expect(main.getByTestId('note-segment')).toHaveCount(FAKE_NOTE_SEGMENTS.length)
    await main.getByTestId('note-generate-summary').click()
    await expect(main.getByTestId('note-summary')).toHaveText(FAKE_NOTE_SUMMARY.summary)
  })

  test('keeps a renamed title after reloading', async () => {
    const main = await findWindow(app, 'index.html')
    await recordNote(main)
    await main.getByTestId('note-row').click()
    await main.getByTestId('note-title').click()
    await main.getByTestId('note-title-input').fill('Client kickoff')
    await main.getByTestId('note-title-input').press('Enter')
    await expect(main.getByTestId('note-row-title')).toHaveText('Client kickoff')
    await main.reload()
    await main.getByTestId('nav-notetaker').click()
    await expect(main.getByTestId('note-row-title')).toHaveText('Client kickoff')
  })

  test('deletes a note', async () => {
    const main = await findWindow(app, 'index.html')
    await recordNote(main)
    await main.getByTestId('note-row').click()
    await main.getByTestId('note-delete').click()
    await main.getByTestId('note-delete-confirm').click()
    await expect(main.getByTestId('note-row')).toHaveCount(0)
  })
})
