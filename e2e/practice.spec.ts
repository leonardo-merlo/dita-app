import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { _electron as electron, expect, test, type ElectronApplication, type Page } from '@playwright/test'
import { FAKE_ANSWER_COMMENT } from '../src/main/coaches/fake-personal-coach'
import { FAKE_PRACTICE_REWRITE, FAKE_PRACTICE_SCORE, FAKE_PRACTICE_SUMMARY } from '../src/main/practice/fake-practice'
import { ONLY_TEXT_FILES_MESSAGE } from '../src/shared/practice'

const ANSWER = 'Eu trabalhei com atendimento comercial por cinco anos e hoje sou desenvolvedor full stack.'
const SET_NAME = 'Full Stack interview'
const RESUME = 'Five years in sales, now a full stack developer.'
let app: ElectronApplication

async function getMainWindow(application: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 50; attempt++) {
    const found = application.windows().find((window) => window.url().includes('index.html'))
    if (found) return found
    await new Promise((resolve) => setTimeout(resolve, 100))
  }
  throw new Error('Main window not found')
}

async function dictate(application: ElectronApplication): Promise<void> {
  await application.evaluate(async () => {
    const hook = (globalThis as unknown as { transcriptorE2E: { dictate: () => Promise<void> } }).transcriptorE2E
    await hook.dictate()
  })
}

async function createSet(window: Page, name: string = SET_NAME): Promise<void> {
  await window.getByTestId('nav-practice').click()
  await window.getByTestId('practice-new-set').click()
  await window.getByTestId('practice-set-name').fill(name)
  await window.getByTestId('practice-set-save').click()
}

async function openNewQuestion(window: Page, target: string | null = null): Promise<void> {
  await createSet(window)
  await window.getByTestId('practice-set-open').click()
  await window.getByTestId('practice-question-input').fill('Tell me about yourself')
  if (target !== null) await window.getByTestId('practice-question-target-select').selectOption(target)
  await window.getByTestId('practice-question-add').click()
  await window.getByTestId('practice-question-open').click()
}

async function openDocumentForm(window: Page): Promise<void> {
  await window.getByTestId('practice-tab-documents').click()
  await window.getByTestId('practice-new-document').click()
}

async function createDocument(window: Page): Promise<void> {
  await openDocumentForm(window)
  await window.getByTestId('practice-document-name').fill('Résumé')
  await window.getByTestId('practice-document-content').fill(RESUME)
  await window.locator('label').filter({ hasText: SET_NAME }).getByTestId('practice-document-set').check()
  await window.getByTestId('practice-document-save').click()
}

async function createUnlinkedDocument(window: Page): Promise<void> {
  await openDocumentForm(window)
  await window.getByTestId('practice-document-name').fill('Résumé')
  await window.getByTestId('practice-document-content').fill(RESUME)
  await window.getByTestId('practice-document-save').click()
  await window.getByTestId('practice-tab-sets').click()
}

async function chooseLinks(window: Page): Promise<void> {
  await window.getByTestId('practice-set-links-open').click()
  await window.locator('label').filter({ hasText: 'Résumé' }).getByTestId('practice-set-links-document').click()
  await window.locator('label').filter({ hasText: 'Vinh Giang' }).getByTestId('practice-set-links-coach').click()
  await window.getByTestId('practice-set-links-save').click()
  await expect(window.getByTestId('practice-set-links')).toHaveCount(0)
}

async function answerQuestion(window: Page): Promise<void> {
  await window.getByTestId('practice-answer').click()
  await expect(window.getByTestId('practice-armed')).toBeVisible()
  await dictate(app)
  await expect(window.getByTestId('practice-feedback-summary')).toHaveText(FAKE_PRACTICE_SUMMARY)
}

async function moveAnswersToPreviousDay(application: ElectronApplication): Promise<void> {
  await application.evaluate(({ app: electronApp }, createdAt) => {
    const { DatabaseSync } = process.getBuiltinModule('node:sqlite')
    const { join: joinPath } = process.getBuiltinModule('node:path')
    const db = new DatabaseSync(joinPath(electronApp.getPath('userData'), 'transcriptor.db'))
    db.prepare('UPDATE practice_attempts SET created_at = ?').run(createdAt)
    db.close()
  }, new Date(Date.now() - 86_400_000).toISOString())
}

test.beforeEach(async () => {
  app = await electron.launch({
    args: ['.', '--lang=en-US'],
    env: {
      ...process.env,
      TRANSCRIPTOR_USER_DATA: mkdtempSync(join(tmpdir(), 'transcriptor-e2e-')),
      TRANSCRIPTOR_DISABLE_HOOKS: '1',
      TRANSCRIPTOR_FAKE_TRANSCRIPT: ANSWER,
      TRANSCRIPTOR_FAKE_RECORDER: '1',
      TRANSCRIPTOR_FAKE_PRACTICE: '1',
      TRANSCRIPTOR_FAKE_COACHES: '1'
    }
  })
})

test.afterEach(async () => {
  await app.evaluate(({ app: electronApp }) => {
    electronApp.exit(0)
  })
})

test.describe('practice', () => {
  test('creates a set with a question', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await expect(window.getByTestId('practice-question-title')).toHaveText('Tell me about yourself')
  })

  test('shows each set in its own card', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createSet(window, 'Interview in English')
    await expect(window.getByTestId('practice-set-card')).toHaveCount(2)
  })

  test('scores a dictated answer without pasting it', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await expect(window.getByTestId('practice-feedback-score')).toHaveText(String(FAKE_PRACTICE_SCORE))
    await window.getByTestId('practice-block-answer-toggle').click()
    await expect(window.getByTestId('practice-answer-text')).toHaveText(ANSWER)
  })

  test('shows the question score in the set', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-back').click()
    await expect(window.getByTestId('practice-set-page-score')).toHaveText(String(FAKE_PRACTICE_SCORE))
  })

  test('shows the date beside each answer score', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    const today = new Date()
    const date = `${String(today.getMonth() + 1).padStart(2, '0')}/${String(today.getDate()).padStart(2, '0')}`
    await expect(window.getByTestId('practice-attempt-bar-label')).toHaveText(`${FAKE_PRACTICE_SCORE} · ${date}`)
  })

  test('shows no score chart with answers on a single day', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-back').click()
    await expect(window.getByTestId('practice-set-page-score')).toHaveText(String(FAKE_PRACTICE_SCORE))
    await expect(window.getByTestId('practice-score-chart')).toHaveCount(0)
  })

  test('shows the score chart after answers on two days', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await moveAnswersToPreviousDay(app)
    await answerQuestion(window)
    await window.getByTestId('practice-back').click()
    await expect(window.getByTestId('practice-score-chart-point')).toHaveCount(2)
  })

  test('deletes an answer', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-attempt-delete').click()
    await window.getByTestId('practice-attempt-delete-confirm').click()
    await expect(window.getByTestId('practice-attempt-row')).toHaveCount(0)
  })

  test('saves extra instructions for the evaluator of a set', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-new-set').click()
    await window.getByTestId('practice-set-name').fill(SET_NAME)
    await window.getByTestId('practice-set-evaluator').fill('Be strict about numbers.')
    await window.getByTestId('practice-set-save').click()
    await window.getByTestId('practice-set-edit').click()
    await expect(window.getByTestId('practice-set-evaluator')).toHaveValue('Be strict about numbers.')
  })

  test('links a document to a set', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createDocument(window)
    await expect(window.getByTestId('practice-document-meta')).toHaveText(`${RESUME.length} characters · Sets: ${SET_NAME}`)
  })

  test('loads the text of a .txt file', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await openDocumentForm(window)
    await window.getByTestId('practice-document-file').setInputFiles({ name: 'resume.txt', mimeType: 'text/plain', buffer: Buffer.from(RESUME) })
    await expect(window.getByTestId('practice-document-content')).toHaveValue(RESUME)
  })

  test('rejects a file that is not .txt or .md', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await openDocumentForm(window)
    await window.getByTestId('practice-document-file').setInputFiles({ name: 'resume.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') })
    await expect(window.getByTestId('practice-document-file-error')).toHaveText(ONLY_TEXT_FILES_MESSAGE)
    await expect(window.getByTestId('practice-document-content')).toHaveValue('')
  })

  test('shows the linked documents on the set page', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createDocument(window)
    await window.getByTestId('practice-tab-sets').click()
    await window.getByTestId('practice-set-open').click()
    await expect(window.getByTestId('practice-set-documents')).toHaveText('Documents: Résumé')
  })

  test('edits a linked document from the set page', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createDocument(window)
    await window.getByTestId('practice-tab-sets').click()
    await window.getByTestId('practice-set-open').click()
    await window.getByTestId('practice-set-document-open').click()
    await expect(window.getByTestId('practice-set-document-shared')).toHaveText('This document is used by every set that includes it.')
    await window.getByTestId('practice-set-document-content').fill('Seven years in sales, now a full stack developer.')
    await window.getByTestId('practice-set-document-save').click()
    await expect(window.getByTestId('practice-set-document-content')).toHaveCount(0)
    await window.getByTestId('practice-back').click()
    await window.getByTestId('practice-tab-documents').click()
    await window.getByTestId('practice-document-edit').click()
    await expect(window.getByTestId('practice-document-content')).toHaveValue('Seven years in sales, now a full stack developer.')
  })

  test('shows the target time of a question', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window, '90')
    await expect(window.getByTestId('practice-question-target')).toHaveText('Target: 90 s')
  })

  test('shows the target time in the question list', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window, '90')
    await window.getByTestId('practice-back').click()
    await expect(window.getByTestId('practice-question-row-target')).toHaveText('90 s')
  })

  test('shows no target time in the list for a question without one', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await window.getByTestId('practice-back').click()
    await expect(window.getByTestId('practice-question-row')).toHaveCount(1)
    await expect(window.getByTestId('practice-question-row-target')).toHaveCount(0)
  })

  test('shows how to improve an answer against the question target', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window, '90')
    await answerQuestion(window)
    await window.getByTestId('practice-block-direction-toggle').click()
    await window.getByTestId('practice-block-reflection-toggle').click()
    await expect(window.getByTestId('practice-direction')).toBeVisible()
    await expect(window.getByTestId('practice-direction-step')).toHaveCount(4)
    await expect(window.getByTestId('practice-timing')).toContainText('target 1:30')
  })

  test('opens the example answer', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-block-answer-toggle').click()
    await expect(window.getByTestId('practice-rewrite')).toBeHidden()
    await window.getByTestId('practice-example-toggle').click()
    await expect(window.getByTestId('practice-rewrite')).toHaveText(FAKE_PRACTICE_REWRITE)
  })

  test('starts the detailed feedback blocks collapsed', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await expect(window.locator('[data-testid^="practice-block-"][aria-expanded="false"]')).toHaveCount(5)
    await expect(window.getByTestId('practice-fix')).toBeVisible()
    await expect(window.getByTestId('practice-feedback-criterion')).toHaveCount(0)
  })

  test('opens a feedback block when its header is clicked', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-block-criteria-toggle').click()
    await expect(window.getByTestId('practice-feedback-criterion')).toHaveCount(5)
  })

  test('keeps the opened feedback blocks open after leaving the question', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await window.getByTestId('practice-block-strengths-toggle').click()
    await window.getByTestId('practice-back').click()
    await window.getByTestId('practice-question-open').click()
    await expect(window.getByTestId('practice-block-strengths')).toBeVisible()
    await expect(window.getByTestId('practice-block-criteria')).toHaveCount(0)
  })

  test('shows the coaches linked to a set on its page', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-new-set').click()
    await window.getByTestId('practice-set-name').fill(SET_NAME)
    await window.locator('label').filter({ hasText: 'Vinh Giang' }).getByTestId('practice-set-coach').check()
    await window.getByTestId('practice-set-save').click()
    await window.getByTestId('practice-set-open').click()
    await expect(window.getByTestId('practice-set-coaches')).toHaveText('Mentors: Vinh Giang')
  })

  test('links a document and a mentor from the set page', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createUnlinkedDocument(window)
    await window.getByTestId('practice-set-open').click()
    await chooseLinks(window)
    await expect(window.getByTestId('practice-set-documents')).toHaveText('Documents: Résumé')
    await expect(window.getByTestId('practice-set-coaches')).toHaveText('Mentors: Vinh Giang')
  })

  test('unlinks a document and a mentor from the set page', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await createUnlinkedDocument(window)
    await window.getByTestId('practice-set-open').click()
    await chooseLinks(window)
    await chooseLinks(window)
    await expect(window.getByTestId('practice-set-documents')).toHaveText('No documents · Link them from Documents')
    await expect(window.getByTestId('practice-set-coaches')).toHaveText('No mentors')
  })

  test('keeps the evaluator instructions after choosing links', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-new-set').click()
    await window.getByTestId('practice-set-name').fill(SET_NAME)
    await window.getByTestId('practice-set-evaluator').fill('Be strict about numbers.')
    await window.getByTestId('practice-set-save').click()
    await createUnlinkedDocument(window)
    await window.getByTestId('practice-set-open').click()
    await chooseLinks(window)
    await window.getByTestId('practice-back').click()
    await window.getByTestId('practice-set-edit').click()
    await expect(window.getByTestId('practice-set-evaluator')).toHaveValue('Be strict about numbers.')
  })

  test('closes the link picker without changes on cancel', async () => {
    const window = await getMainWindow(app)
    await createSet(window)
    await window.getByTestId('practice-set-open').click()
    await window.getByTestId('practice-set-links-open').click()
    await window.locator('label').filter({ hasText: 'Vinh Giang' }).getByTestId('practice-set-links-coach').click()
    await window.getByTestId('practice-set-links-cancel').click()
    await expect(window.getByTestId('practice-set-coaches')).toHaveText('No mentors')
  })

  test('shows the comment of a linked coach after an answer', async () => {
    const window = await getMainWindow(app)
    await window.getByTestId('nav-practice').click()
    await window.getByTestId('practice-new-set').click()
    await window.getByTestId('practice-set-name').fill(SET_NAME)
    await window.locator('label').filter({ hasText: 'Vinh Giang' }).getByTestId('practice-set-coach').check()
    await window.getByTestId('practice-set-save').click()
    await window.getByTestId('practice-set-open').click()
    await window.getByTestId('practice-question-input').fill('Tell me about yourself')
    await window.getByTestId('practice-question-add').click()
    await window.getByTestId('practice-question-open').click()
    await answerQuestion(window)
    await expect(window.getByTestId('practice-coach-comment')).toHaveText(`Vinh Giang: ${FAKE_ANSWER_COMMENT}`)
  })

  test('shows no coach comments for a set without coaches', async () => {
    const window = await getMainWindow(app)
    await openNewQuestion(window)
    await answerQuestion(window)
    await expect(window.getByTestId('practice-block-comments-toggle')).toHaveCount(0)
  })
})
