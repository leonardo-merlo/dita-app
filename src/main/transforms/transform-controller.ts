import type { Transform } from '@shared/types'
import type { Paster } from '../dictation/dictation-controller'
import type { TextTransformer } from './groq-text-transformer'
import type { OverlayDisplay } from '../windows/overlay-presenter'
import { KeysHeldError, type SelectionCapture } from './selection-reader'
import { API_KEY_MESSAGE, SELECTION_TOO_LONG_MESSAGE, isApiKeyError } from './transform-errors'
import { MAX_SELECTION_LENGTH } from './transform-validation'

export interface TransformControllerDeps {
  findByShortcut: (shortcut: number) => Transform | null
  selection: { read(): Promise<SelectionCapture> }
  transformer: TextTransformer
  paster: Paster
  writeClipboard: (text: string) => void
  isBusyElsewhere: () => boolean
  overlay: OverlayDisplay
}

const DONE_VISIBLE_MS = 1_000
const ERROR_VISIBLE_MS = 5_000

export class TransformController {
  private running = false

  constructor(private readonly deps: TransformControllerDeps) {}

  get busy(): boolean {
    return this.running
  }

  async runShortcut(shortcut: number): Promise<void> {
    if (this.running || this.deps.isBusyElsewhere()) return
    const transform = this.deps.findByShortcut(shortcut)
    if (!transform) return
    this.running = true
    const read: { capture: SelectionCapture | null } = { capture: null }
    try {
      await this.run(transform, read)
    } catch {
      if (read.capture) await this.restoreQuietly(read.capture)
      try {
        this.showError('Transform failed — your text was not changed', null)
      } catch {
        // The overlay is unavailable, so there is nothing left to tell the user.
      }
    } finally {
      this.running = false
    }
  }

  private async run(transform: Transform, read: { capture: SelectionCapture | null }): Promise<void> {
    let capture: SelectionCapture
    try {
      capture = await this.deps.selection.read()
      read.capture = capture
    } catch (error) {
      this.showError(error instanceof KeysHeldError ? error.message : 'Could not read the selection', null)
      return
    }
    const text = capture.text.trim()
    if (text === '' || text.length > MAX_SELECTION_LENGTH) {
      await this.restoreQuietly(capture)
      this.showError(text === '' ? 'Select some text first' : SELECTION_TOO_LONG_MESSAGE, null)
      return
    }
    this.deps.overlay.show({ kind: 'processing', activity: 'transform' })
    let result: string
    try {
      result = await this.deps.transformer.transform(text, transform.prompt)
    } catch (error) {
      await this.restoreQuietly(capture)
      if (isApiKeyError(error)) this.showError(API_KEY_MESSAGE, 'open-settings')
      else this.showError('Transform failed — your text was not changed', null)
      return
    }
    const leading = capture.text.slice(0, capture.text.length - capture.text.trimStart().length)
    const trailing = capture.text.slice(capture.text.trimEnd().length)
    result = `${leading}${result}${trailing}`
    try {
      await this.deps.paster.paste(result)
    } catch {
      try {
        this.deps.writeClipboard(result)
      } catch {
        await this.restoreQuietly(capture)
        this.showError('Could not paste the result — your text was not changed', null)
        return
      }
      this.showError('Could not paste — the result is in your clipboard', null)
      return
    }
    await this.restoreQuietly(capture)
    this.deps.overlay.showFor({ kind: 'done' }, DONE_VISIBLE_MS)
  }

  private showError(message: string, action: 'open-settings' | null): void {
    this.deps.overlay.showFor({ kind: 'error', message, action }, ERROR_VISIBLE_MS)
  }

  private async restoreQuietly(capture: SelectionCapture): Promise<void> {
    await capture.restore().catch(() => undefined)
  }
}
