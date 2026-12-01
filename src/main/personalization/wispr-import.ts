import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { messageOf } from '@shared/text'
import type {
  WisprImportPreview,
  WisprImportResult,
  WisprSnippetPreview,
  WisprTransformPreview,
  WisprWordPreview,
  WritingStyle
} from '@shared/types'
import type { Db } from '../storage/database'
import type { ImportedDictationInput, ImportedDictationStore } from '../storage/imported-dictation-store'
import type { SettingsStore } from '../storage/settings-store'
import type { TransformStore } from '../transforms/transform-store'
import { validateTransformInput } from '../transforms/transform-validation'
import type { DictionaryStore } from './dictionary-store'
import { normalizeKey } from './normalize'
import type { SnippetStore } from './snippet-store'
import { ValidationError, validateDictionaryInput, validateSnippetInput } from './validation'
import { historyPreview, planWisprHistory, readWisprHistory, type WisprHistoryRow } from './wispr-history'

interface WisprRow {
  id: string
  phrase: string
  replacement: string | null
  isSnippet: number
}

interface Selection {
  wordKeys: Set<string>
  snippetKeys: Set<string>
  transformKeys: Set<string>
  style: boolean
  history: boolean
}

export interface WisprImporterDeps {
  db: Db
  dictionary: DictionaryStore
  snippets: SnippetStore
  transforms: TransformStore
  settings: SettingsStore
  imported: ImportedDictationStore
  getDataDir: () => string
}

const STYLE_BY_WISPR_VALUE = new Map<string, WritingStyle>([
  ['formal', 'formal'],
  ['casual', 'casual'],
  ['veryCasual', 'veryCasual']
])

function valueAt(value: unknown, path: string[]): unknown {
  let current = value
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined
    current = (current as Record<string, unknown>)[key]
  }
  return current
}

interface PolishPromptRow {
  key: string
  name: unknown
  prompt: unknown
}

interface WisprData {
  rows: WisprRow[]
  polishPrompts: PolishPromptRow[]
  history: WisprHistoryRow[] | null
}

function readPolishPrompts(db: DatabaseSync): PolishPromptRow[] {
  try {
    const row = db.prepare('SELECT polishPrompts FROM UserContext ORDER BY id LIMIT 1').get() as { polishPrompts: unknown } | undefined
    if (typeof row?.polishPrompts !== 'string') return []
    const parsed: unknown = JSON.parse(row.polishPrompts)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return []
    return Object.entries(parsed as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([key, value]) => ({ key, name: valueAt(value, ['prompt_name']), prompt: valueAt(value, ['prompt']) }))
  } catch {
    // Any read or parse problem means no Transforms group is offered, as the spec requires.
    return []
  }
}

function readWisprData(databasePath: string): WisprData {
  const db = new DatabaseSync(`${pathToFileURL(databasePath).href}?immutable=1`, { readOnly: true })
  try {
    const rows = db
      .prepare(
        'SELECT CAST(id AS TEXT) AS id, phrase, replacement, isSnippet FROM Dictionary WHERE isDeleted = 0 ORDER BY phrase COLLATE NOCASE'
      )
      .all() as unknown as WisprRow[]
    return { rows, polishPrompts: readPolishPrompts(db), history: readWisprHistory(db) }
  } finally {
    db.close()
  }
}

function readWisprStyle(configPath: string): WritingStyle | null {
  try {
    const value = valueAt(JSON.parse(readFileSync(configPath, 'utf8')), ['prefs', 'user', 'personalizationStyles', 'other'])
    return typeof value === 'string' ? (STYLE_BY_WISPR_VALUE.get(value) ?? null) : null
  } catch {
    return null
  }
}

function stringSet(value: unknown): Set<string> {
  return new Set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])
}

function sanitizeSelection(selection: unknown): Selection {
  const fields = typeof selection === 'object' && selection !== null ? (selection as Record<string, unknown>) : {}
  return {
    wordKeys: stringSet(fields['wordKeys']),
    snippetKeys: stringSet(fields['snippetKeys']),
    transformKeys: stringSet(fields['transformKeys']),
    style: fields['style'] === true,
    history: fields['history'] === true
  }
}

export class WisprImporter {
  constructor(private readonly deps: WisprImporterDeps) {}

  preview(): WisprImportPreview {
    const dataDir = this.deps.getDataDir()
    const databasePath = join(dataDir, 'flow.sqlite')
    if (!existsSync(databasePath)) return { kind: 'not-found' }
    let data: WisprData
    try {
      data = readWisprData(databasePath)
    } catch (error) {
      return { kind: 'error', message: `Could not read Wispr Flow data: ${messageOf(error)}` }
    }
    const style = readWisprStyle(join(dataDir, 'config.json'))
    return {
      kind: 'ready',
      words: this.previewWords(data.rows.filter((row) => row.isSnippet === 0)),
      snippets: this.previewSnippets(data.rows.filter((row) => row.isSnippet !== 0)),
      transforms: this.previewTransforms(data.polishPrompts),
      style: style === null ? null : { value: style, isCurrent: this.deps.settings.get().style === style },
      history: data.history === null ? null : historyPreview(planWisprHistory(data.history, this.deps.imported.externalIds('wispr')))
    }
  }

  apply(selection: unknown): WisprImportResult {
    const chosen = sanitizeSelection(selection)
    const preview = this.preview()
    if (preview.kind === 'not-found') throw new Error('Wispr Flow data not found on this PC')
    if (preview.kind === 'error') throw new Error(preview.message)
    const words = preview.words.filter((word) => word.status === 'new' && chosen.wordKeys.has(word.key))
    const snippets = preview.snippets.filter((snippet) => snippet.status === 'new' && chosen.snippetKeys.has(snippet.key))
    const transforms = preview.transforms.filter((transform) => transform.status === 'new' && chosen.transformKeys.has(transform.key))
    const style = chosen.style && preview.style !== null && !preview.style.isCurrent ? preview.style.value : null
    const history: ImportedDictationInput[] =
      chosen.history && preview.history !== null && preview.history.newCount > 0 ? this.newHistoryEntries() : []

    this.deps.db.exec('BEGIN')
    try {
      for (const word of words) this.deps.dictionary.create({ phrase: word.phrase, replacement: word.replacement }, 'wispr-import')
      for (const snippet of snippets) {
        this.deps.snippets.create({ trigger: snippet.trigger, expansion: snippet.expansion }, 'wispr-import')
      }
      for (const transform of transforms) {
        this.deps.transforms.create({ name: transform.name, prompt: transform.prompt, shortcut: null }, 'wispr-import')
      }
      for (const entry of history) this.deps.imported.insert(entry)
      if (style !== null) this.deps.settings.update({ style })
      this.deps.db.exec('COMMIT')
    } catch (error) {
      if (this.deps.db.isTransaction) this.deps.db.exec('ROLLBACK')
      throw error
    }
    return { words: words.length, snippets: snippets.length, transforms: transforms.length, style: style !== null, history: history.length }
  }

  private newHistoryEntries(): ImportedDictationInput[] {
    const rows = readWisprData(join(this.deps.getDataDir(), 'flow.sqlite')).history ?? []
    return planWisprHistory(rows, this.deps.imported.externalIds('wispr')).entries
  }

  private previewTransforms(prompts: PolishPromptRow[]): WisprTransformPreview[] {
    const seen = new Set<string>()
    return prompts.map((entry): WisprTransformPreview => {
      try {
        const input = validateTransformInput({ name: entry.name, prompt: entry.prompt, shortcut: null })
        const key = normalizeKey(input.name)
        const exists = seen.has(key) || this.deps.transforms.hasName(input.name)
        seen.add(key)
        return { key: entry.key, name: input.name, prompt: input.prompt, status: exists ? 'exists' : 'new', reason: null }
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error
        return {
          key: entry.key,
          name:
            typeof entry.name === 'string'
              ? entry.name
              : typeof entry.name === 'number' || typeof entry.name === 'boolean'
                ? String(entry.name)
                : '',
          prompt: typeof entry.prompt === 'string' ? entry.prompt : '',
          status: 'invalid',
          reason: error.message
        }
      }
    })
  }

  private previewWords(rows: WisprRow[]): WisprWordPreview[] {
    const seen = new Set<string>()
    return rows.map((row): WisprWordPreview => {
      try {
        const input = validateDictionaryInput({ phrase: row.phrase, replacement: row.replacement })
        const key = normalizeKey(input.phrase)
        const exists = seen.has(key) || this.deps.dictionary.hasPhrase(input.phrase)
        seen.add(key)
        return { key: row.id, phrase: input.phrase, replacement: input.replacement, status: exists ? 'exists' : 'new', reason: null }
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error
        return { key: row.id, phrase: typeof row.phrase === 'string' ? row.phrase : String(row.phrase), replacement: typeof row.replacement === 'string' ? row.replacement : null, status: 'invalid', reason: error.message }
      }
    })
  }

  private previewSnippets(rows: WisprRow[]): WisprSnippetPreview[] {
    const seen = new Set<string>()
    return rows.map((row): WisprSnippetPreview => {
      try {
        const input = validateSnippetInput({ trigger: row.phrase, expansion: row.replacement ?? '' })
        const key = normalizeKey(input.trigger)
        const exists = seen.has(key) || this.deps.snippets.hasTrigger(input.trigger)
        seen.add(key)
        return { key: row.id, trigger: input.trigger, expansion: input.expansion, status: exists ? 'exists' : 'new', reason: null }
      } catch (error) {
        if (!(error instanceof ValidationError)) throw error
        return { key: row.id, trigger: typeof row.phrase === 'string' ? row.phrase : String(row.phrase), expansion: typeof row.replacement === 'string' ? row.replacement : '', status: 'invalid', reason: error.message }
      }
    })
  }
}
