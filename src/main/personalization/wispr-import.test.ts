import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import type { Snippet, Transform, WisprImportPreview } from '@shared/types'
import { openDatabase, type Db } from '../storage/database'
import { ImportedDictationStore } from '../storage/imported-dictation-store'
import { SettingsStore } from '../storage/settings-store'
import { TransformStore } from '../transforms/transform-store'
import { DictionaryStore } from './dictionary-store'
import { createFakeWisprData, type FakeWisprHistoryRow, type FakeWisprRow } from './fake-wispr-data'
import { SnippetStore } from './snippet-store'
import { WisprImporter } from './wispr-import'

const plainEncryptor = { encrypt: (plain: string) => plain, decrypt: (cipher: string) => cipher }
const now = (): Date => new Date('2026-11-10T10:00:00.000Z')

const ROWS: FakeWisprRow[] = [
  { id: 'w1', phrase: 'Claude', replacement: null, isSnippet: false },
  { id: 'w2', phrase: 'btw', replacement: 'by the way', isSnippet: false },
  { id: 's1', phrase: 'my email address', replacement: 'alex@example.com', isSnippet: true },
  { id: 's2', phrase: 'old snippet', replacement: 'gone', isSnippet: true, isDeleted: true },
  { id: 's3', phrase: 'huge', replacement: 'x'.repeat(2001), isSnippet: true }
]

let db: Db
let dictionary: DictionaryStore
let snippets: SnippetStore
let transforms: TransformStore
let settings: SettingsStore
let imported: ImportedDictationStore
let dataDir: string

const POLISH_PROMPTS = JSON.stringify({
  polish_prompt_2: { prompt_name: 'Email Tone', prompt: 'Rewrite as a boss.', shortcut: [162, 165, 188] },
  polish_prompt_1: { prompt_name: 'Prompt Engineer', prompt: 'Turn this into a prompt.', shortcut: [161, 188] },
  polish_prompt_3: { prompt_name: '', prompt: 'No name.' }
})

function withPolishPrompts(json: string): void {
  dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
  createFakeWisprData(dataDir, ROWS, 'veryCasual', { polishPromptsJson: json })
}

function importer(
  snippetStore: SnippetStore = snippets,
  transformStore: TransformStore = transforms,
  importedStore: ImportedDictationStore = imported
): WisprImporter {
  return new WisprImporter({ db, dictionary, snippets: snippetStore, transforms: transformStore, settings, imported: importedStore, getDataDir: () => dataDir })
}

function ready(preview: WisprImportPreview): Extract<WisprImportPreview, { kind: 'ready' }> {
  if (preview.kind !== 'ready') throw new Error(`Expected a ready preview, got ${preview.kind}`)
  return preview
}

beforeEach(() => {
  db = openDatabase(':memory:')
  dictionary = new DictionaryStore(db, now)
  snippets = new SnippetStore(db, now)
  transforms = new TransformStore(db, now)
  settings = new SettingsStore(db, plainEncryptor)
  imported = new ImportedDictationStore(db, now)
  dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
  createFakeWisprData(dataDir, ROWS, 'veryCasual')
})

describe('previewing Wispr Flow data', () => {
  it('reports when the data folder does not exist', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'missing')
    expect(importer().preview()).toEqual({ kind: 'not-found' })
  })

  it('lists dictionary words with their replacements', () => {
    expect(ready(importer().preview()).words.map((w) => [w.phrase, w.replacement, w.status])).toEqual([
      ['btw', 'by the way', 'new'],
      ['Claude', null, 'new']
    ])
  })

  it('skips deleted snippets', () => {
    expect(ready(importer().preview()).snippets.map((s) => s.trigger)).toEqual(['huge', 'my email address'])
  })

  it('marks a snippet over the length limit as invalid', () => {
    expect(ready(importer().preview()).snippets.find((s) => s.key === 's3')).toMatchObject({ trigger: 'huge', status: 'invalid' })
  })

  it('marks words that already exist', () => {
    dictionary.create({ phrase: 'claude', replacement: null })
    expect(ready(importer().preview()).words.find((w) => w.key === 'w1')?.status).toBe('exists')
  })

  it('maps the style used for other apps', () => {
    expect(ready(importer().preview()).style).toEqual({ value: 'veryCasual', isCurrent: false })
  })

  it('offers no style when config.json is missing', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
    createFakeWisprData(dataDir, ROWS, null)
    expect(ready(importer().preview()).style).toBeNull()
  })

  it('reports an unreadable database', () => {
    dataDir = mkdtempSync(join(tmpdir(), 'transcriptor-wispr-'))
    const other = new DatabaseSync(join(dataDir, 'flow.sqlite'))
    other.exec('CREATE TABLE Unrelated (id INTEGER)')
    other.close()
    expect(importer().preview()).toMatchObject({ kind: 'error' })
  })

  it('does not change or add Wispr Flow files', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
    createFakeWisprData(dataDir, ROWS, 'veryCasual', { wal: true })
    const holder = new DatabaseSync(join(dataDir, 'flow.sqlite'))
    try {
      holder.exec('BEGIN EXCLUSIVE')
      const before = readdirSync(dataDir).sort()
      const preview = importer().preview()
      expect(preview.kind).toBe('ready')
      expect(readdirSync(dataDir).sort()).toEqual(before)
    } finally {
      holder.close()
    }
  })

  it('marks a duplicate inside the Wispr data as existing', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
    createFakeWisprData(
      dataDir,
      [
        { id: 'a', phrase: 'Claude', replacement: null, isSnippet: false },
        { id: 'b', phrase: 'claude', replacement: null, isSnippet: false }
      ],
      null
    )
    expect(ready(importer().preview()).words.map((w) => w.status)).toEqual(['new', 'exists'])
  })

  it('reads a folder with accented characters', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'João Ção')
    createFakeWisprData(dataDir, ROWS, null)
    expect(ready(importer().preview()).words).toHaveLength(2)
  })
})

describe('applying an import', () => {
  it('imports only the selected new items', () => {
    const result = importer().apply({ wordKeys: ['w1', 's1'], snippetKeys: ['s1', 's3'], style: false, history: false })
    expect(result).toEqual({ words: 1, snippets: 1, transforms: 0, style: false, history: 0 })
  })

  it('tags imported items with the import source', () => {
    importer().apply({ wordKeys: ['w1'], snippetKeys: ['s1'], style: false, history: false })
    expect([dictionary.list()[0]?.source, snippets.list()[0]?.source]).toEqual(['wispr-import', 'wispr-import'])
  })

  it('imports the style', () => {
    importer().apply({ wordKeys: [], snippetKeys: [], style: true, history: false })
    expect(settings.get().style).toBe('veryCasual')
  })

  it('ignores a malformed selection', () => {
    expect(importer().apply('everything')).toEqual({ words: 0, snippets: 0, transforms: 0, style: false, history: 0 })
  })

  it('rolls back everything when a write fails', () => {
    const failing = new (class extends SnippetStore {
      override create(): Snippet {
        throw new Error('disk full')
      }
    })(db, now)
    expect(() => importer(failing).apply({ wordKeys: ['w1'], snippetKeys: ['s1'], style: true, history: false })).toThrow('disk full')
    expect([dictionary.list().length, settings.get().style]).toEqual([0, 'casual'])
  })

  it('skips an existing item on apply', () => {
    dictionary.create({ phrase: 'Claude', replacement: null })
    expect(importer().apply({ wordKeys: ['w1'], snippetKeys: [], style: false, history: false }).words).toBe(0)
  })

  it('does not import a style that is already set', () => {
    settings.update({ style: 'veryCasual' })
    expect(importer().apply({ wordKeys: [], snippetKeys: [], style: true, history: false }).style).toBe(false)
  })

  it('refuses to apply when the data is missing', () => {
    dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'missing')
    expect(() => importer().apply({ wordKeys: [], snippetKeys: [], style: false, history: false })).toThrow('Wispr Flow data not found on this PC')
  })
})

describe('importing polish prompts as transforms', () => {
  it('offers no transforms when Wispr has no UserContext table', () => {
    expect(ready(importer().preview()).transforms).toEqual([])
  })

  it('lists polish prompts by key with their names', () => {
    withPolishPrompts(POLISH_PROMPTS)
    expect(ready(importer().preview()).transforms.map((t) => [t.key, t.name, t.status])).toEqual([
      ['polish_prompt_1', 'Prompt Engineer', 'new'],
      ['polish_prompt_2', 'Email Tone', 'new'],
      ['polish_prompt_3', '', 'invalid']
    ])
  })

  it('marks a transform whose name already exists', () => {
    withPolishPrompts(POLISH_PROMPTS)
    transforms.create({ name: 'email tone', prompt: 'mine', shortcut: null })
    expect(ready(importer().preview()).transforms.find((t) => t.key === 'polish_prompt_2')?.status).toBe('exists')
  })

  it('marks entries that are not objects, have a number name or an oversized prompt as invalid', () => {
    withPolishPrompts(
      JSON.stringify({
        polish_prompt_1: 'not an object',
        polish_prompt_2: { prompt_name: 42, prompt: 'Fine.' },
        polish_prompt_3: { prompt_name: 'Long', prompt: 'x'.repeat(4001) }
      })
    )
    expect(ready(importer().preview()).transforms.map((t) => [t.name, t.status])).toEqual([
      ['', 'invalid'],
      ['42', 'invalid'],
      ['Long', 'invalid']
    ])
  })

  it('marks a second prompt with the same normalized name as existing', () => {
    withPolishPrompts(
      JSON.stringify({
        polish_prompt_1: { prompt_name: 'Boss', prompt: 'One.' },
        polish_prompt_2: { prompt_name: ' boss ', prompt: 'Two.' }
      })
    )
    expect(ready(importer().preview()).transforms.map((t) => t.status)).toEqual(['new', 'exists'])
  })

  it('sorts prompt keys numerically', () => {
    withPolishPrompts(
      JSON.stringify({
        polish_prompt_10: { prompt_name: 'Ten', prompt: 'Ten.' },
        polish_prompt_2: { prompt_name: 'Two', prompt: 'Two.' }
      })
    )
    expect(ready(importer().preview()).transforms.map((t) => t.key)).toEqual(['polish_prompt_2', 'polish_prompt_10'])
  })

  it('offers no transforms when the JSON is invalid', () => {
    withPolishPrompts('{not json')
    expect(ready(importer().preview()).transforms).toEqual([])
  })

  it('imports selected transforms without a shortcut', () => {
    withPolishPrompts(POLISH_PROMPTS)
    importer().apply({ wordKeys: [], snippetKeys: [], transformKeys: ['polish_prompt_1'], style: false, history: false })
    expect(transforms.list()).toMatchObject([{ name: 'Prompt Engineer', shortcut: null, source: 'wispr-import' }])
  })

  it('counts imported transforms', () => {
    withPolishPrompts(POLISH_PROMPTS)
    expect(importer().apply({ wordKeys: [], snippetKeys: [], transformKeys: ['polish_prompt_1', 'polish_prompt_3'], style: false, history: false }).transforms).toBe(1)
  })

  it('rolls back words when a transform write fails', () => {
    withPolishPrompts(POLISH_PROMPTS)
    const failing = new (class extends TransformStore {
      override create(): Transform {
        throw new Error('disk full')
      }
    })(db, now)
    expect(() => importer(snippets, failing).apply({ wordKeys: ['w1'], snippetKeys: [], transformKeys: ['polish_prompt_1'], style: false, history: false })).toThrow('disk full')
    expect(dictionary.list()).toEqual([])
  })
})

describe('reading config.json', () => {
  it('ignores an unknown style value', () => {
    writeFileSync(join(dataDir, 'config.json'), JSON.stringify({ prefs: { user: { personalizationStyles: { other: 'toString' } } } }))
    expect(ready(importer().preview()).style).toBeNull()
  })
})

const HISTORY: FakeWisprHistoryRow[] = [
  { id: 'h1', timestamp: '2026-05-01 10:00:00.000 +00:00', status: 'formatted', asrText: 'tipo bom dia', formattedText: 'Bom dia.', duration: 2 },
  { id: 'h2', timestamp: '2026-11-10 18:25:51.509 +00:00', status: 'raw_transcript', asrText: 'vamos revisar', formattedText: null, duration: 3 },
  { id: 'h3', timestamp: '2026-11-10 19:00:00.000 +00:00', status: 'dismissed', asrText: 'ignored', formattedText: null, duration: 1 },
  { id: 'h4', timestamp: 'not a date', status: 'formatted', asrText: 'broken', formattedText: 'Broken.', duration: 1 }
]

function withHistory(rows: FakeWisprHistoryRow[] = HISTORY): void {
  dataDir = join(mkdtempSync(join(tmpdir(), 'transcriptor-wispr-')), 'Wispr Flow')
  createFakeWisprData(dataDir, ROWS, 'veryCasual', { history: rows })
}

const NO_GROUPS = { wordKeys: [], snippetKeys: [], transformKeys: [], style: false }

describe('previewing Wispr history', () => {
  it('does not offer history when the table is missing', () => {
    expect(ready(importer().preview()).history).toBeNull()
  })

  it('counts new and skipped dictations with their date range', () => {
    withHistory()
    expect(ready(importer().preview()).history).toEqual({
      newCount: 2,
      importedCount: 0,
      skippedCount: 1,
      firstAt: '2026-05-01T10:00:00.000Z',
      lastAt: '2026-11-10T18:25:51.509Z'
    })
  })
})

describe('importing Wispr history', () => {
  it('imports the new dictations', () => {
    withHistory()
    expect(importer().apply({ ...NO_GROUPS, history: true }).history).toBe(2)
  })

  it('stores the raw and final text', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: true })
    const rows = db.prepare('SELECT external_id, raw_text, final_text FROM imported_dictations ORDER BY external_id').all()
    expect(rows).toEqual([
      { external_id: 'h1', raw_text: 'tipo bom dia', final_text: 'Bom dia.' },
      { external_id: 'h2', raw_text: 'vamos revisar', final_text: 'vamos revisar' }
    ])
  })

  it('adds nothing on a second import', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: true })
    expect([importer().apply({ ...NO_GROUPS, history: true }).history, ready(importer().preview()).history?.importedCount]).toEqual([0, 2])
  })

  it('skips history when it is not selected', () => {
    withHistory()
    importer().apply({ ...NO_GROUPS, history: false })
    expect(imported.count()).toBe(0)
  })

  it('leaves the Wispr folder unchanged', () => {
    withHistory()
    const before = readdirSync(dataDir).sort()
    importer().apply({ ...NO_GROUPS, history: true })
    expect(readdirSync(dataDir).sort()).toEqual(before)
  })

  it('rolls back everything when a history write fails', () => {
    withHistory()
    const failing = new (class extends ImportedDictationStore {
      override insert(): void {
        throw new Error('disk full')
      }
    })(db, now)
    const selection = { wordKeys: ['w1'], snippetKeys: [], transformKeys: [], style: false, history: true }
    expect(() => importer(snippets, transforms, failing).apply(selection)).toThrow('disk full')
    expect([dictionary.list().length, imported.count()]).toEqual([0, 0])
  })
})
