import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { FAKE_COACH_SUMMARY } from '../src/main/coach/fake-coach'
import { createFakeWisprData } from '../src/main/personalization/fake-wispr-data'

const DICTATIONS = 20
let app: ElectronApplication

function wisprTimestamp(daysAgo: number): string {
  const iso = new Date(Date.now() - daysAgo * 86_400_000).toISOString()
  return `${iso.slice(0, 10)} ${iso.slice(11, 23)} +00:00`
}

function sentences(index: number): string {
  return `Então tipo a gente precisa revisar o projeto número ${index} hoje com calma. Tipo eu acho que o cliente ${index} vai gostar do resultado final.`
}

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function importWeekAndReview(window: Page): Promise<void> {
  await window.getByTestId('nav-insights').click()
  await window.getByTestId('insights-import').click()
  await window.getByTestId('wispr-import-apply').click()
  await expect(window.getByTestId('wispr-import-result')).toHaveText(`Imported 0 words, 0 snippets and ${DICTATIONS} dictations.`)
  await window.getByTestId('wispr-import-close').click()
  await window.getByTestId('nav-coach').click()
  await window.getByTestId('coach-review').click()
  await expect(window.getByTestId('coach-summary')).toHaveText(FAKE_COACH_SUMMARY)
}

async function startFirstFocusThenPickSecond(window: Page): Promise<void> {
  await window.getByTestId('coach-focus-option').first().click()
  await window.getByTestId('coach-focus-start').click()
  await expect(window.getByTestId('coach-focus-title')).toHaveText('Say tipo less')
  await window.getByTestId('coach-focus-option').nth(1).click()
  await window.getByTestId('coach-focus-start').click()
  await expect(window.getByTestId('coach-replace-confirmation')).toContainText('Replace the focus of the week in progress?')
}

test.beforeEach(async () => {
  const wisprDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-e2e-wispr-')), 'Wispr Flow')
  createFakeWisprData(wisprDir, [], null, {
    history: Array.from({ length: DICTATIONS }, (_, index) => ({
      id: `h${index}`,
      timestamp: wisprTimestamp(1 + (index % 5)),
      status: 'formatted',
      asrText: sentences(index),
      formattedText: sentences(index),
      duration: 10
    }))
  })
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_WISPR_DATA: wisprDir,
      TRANSCRIPTOR_FAKE_COACH: '1'
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('coach', () => {
  test('blocks a review without dictations', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-coach').click()
    await expect(window.getByTestId('coach-not-enough')).toBeVisible()
    await expect(window.getByTestId('coach-review')).toBeDisabled()
  })

  test('reviews the week with quotes from real sentences', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await expect(window.getByTestId('coach-suggestion').first()).toContainText('You said:')
    await expect(window.getByTestId('coach-history-row')).toHaveCount(1)
  })

  test('shows when the latest review was updated', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await expect(window.getByTestId('coach-latest-updated')).toHaveText(/^Updated on \d{2}\/\d{2} at \d{1,2}:\d{2} (AM|PM)$/)
  })

  test('starts a focus with an edited target', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await window.getByTestId('coach-focus-option').first().click()
    await window.getByTestId('coach-target-percent').fill('30')
    await window.getByTestId('coach-target-percent').press('Enter')
    await window.getByTestId('coach-focus-start').click()
    await expect(window.getByTestId('coach-focus-title')).toHaveText('Say tipo less')
    await expect(window.getByTestId('coach-focus-target-percent')).toHaveValue('30')
  })

  test('keeps the active focus when the replacement is cancelled', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await startFirstFocusThenPickSecond(window)
    await window.getByTestId('coach-replace-cancel').click()
    await expect(window.getByTestId('coach-replace-confirmation')).toBeHidden()
    await expect(window.getByTestId('coach-focus-title')).toHaveText('Say tipo less')
  })

  test('replaces the active focus after confirming', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await startFirstFocusThenPickSecond(window)
    await window.getByTestId('coach-replace-confirm').click()
    await expect(window.getByTestId('coach-focus-title')).toHaveText('Shorter sentences')
  })

  test('deletes a review from the history', async () => {
    const window = await getMainWindow(app)
    await importWeekAndReview(window)
    await window.getByTestId('coach-history-delete').click()
    await window.getByTestId('coach-history-delete-confirm').click()
    await expect(window.getByTestId('coach-history-row')).toHaveCount(0)
    await expect(window.getByTestId('coach-empty')).toBeVisible()
  })
})
