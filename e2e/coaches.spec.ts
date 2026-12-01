import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { FAKE_COACH_REPLY } from '../src/main/coaches/fake-personal-coach'

const QUESTION = 'How do I open a talk?'
const SPOKEN = 'Como eu começo uma apresentação sem travar?'
let app: ElectronApplication

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function openVinh(window: Page): Promise<void> {
  await window.getByTestId('nav-practice').click()
  await window.getByTestId('practice-tab-coaches').click()
  await window.getByTestId('coach-row').filter({ hasText: 'Vinh Giang' }).getByTestId('coach-open').click()
  await expect(window.getByTestId('coach-chat-title')).toHaveText('Vinh Giang')
}

test.beforeEach(async () => {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_FAKE_COACHES: '1',
      TRANSCRIPTOR_FAKE_RECORDER: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: SPOKEN
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('personal coaches', () => {
  test('starts with Vinh Giang', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-tab-coaches').click()
    await expect(window.getByTestId('coach-name')).toHaveText(['Vinh Giang'])
  })

  test('shows the ElevenLabs voice as coming soon', async () => {
    const window = await getMainWindow(app)
    await openVinh(window)
    await expect(window.getByTestId('coach-voice-soon')).toHaveText('Voice (ElevenLabs) — coming soon')
  })

  test('answers a message and keeps the conversation after a reload', async () => {
    const window = await getMainWindow(app)
    await openVinh(window)
    await window.getByTestId('coach-input').fill(QUESTION)
    await window.getByTestId('coach-send').click()
    await expect(window.locator('[data-testid="coach-message"][data-role="coach"]')).toHaveText(FAKE_COACH_REPLY)
    await window.reload()
    await openVinh(window)
    await expect(window.getByTestId('coach-message')).toHaveText([QUESTION, FAKE_COACH_REPLY])
  })

  test('dictates a message into the input', async () => {
    const window = await getMainWindow(app)
    await openVinh(window)
    await window.getByTestId('coach-mic').click()
    await expect(window.getByTestId('coach-recording')).toBeVisible()
    await window.getByTestId('coach-mic').click()
    await expect(window.getByTestId('coach-input')).toHaveValue(SPOKEN)
  })

  test('creates, edits and deletes a coach', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-tab-coaches').click()
    await window.getByTestId('coaches-new').click()
    await window.getByTestId('coach-form-name').fill('Story coach')
    await window.getByTestId('coach-form-focus').fill('Stories')
    await window.getByTestId('coach-form-method').fill('You are a storytelling coach.')
    await window.getByTestId('coach-form-save').click()
    await expect(window.getByTestId('coach-name')).toHaveText(['Vinh Giang', 'Story coach'])
    const row = window.getByTestId('coach-row').filter({ hasText: 'Story coach' })
    await row.getByTestId('coach-edit').click()
    await window.getByTestId('coach-form-name').fill('Interview coach')
    await window.getByTestId('coach-form-save').click()
    await expect(window.getByTestId('coach-name')).toHaveText(['Vinh Giang', 'Interview coach'])
    const edited = window.getByTestId('coach-row').filter({ hasText: 'Interview coach' })
    await edited.getByTestId('coach-delete').click()
    await edited.getByTestId('coach-delete-confirm').click()
    await expect(window.getByTestId('coach-name')).toHaveText(['Vinh Giang'])
  })
})
