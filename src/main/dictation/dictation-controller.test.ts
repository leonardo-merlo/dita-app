import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Groq from 'groq-sdk'
import { describe, expect, it, vi } from 'vitest'
import { encodeWav } from '@shared/wav'
import { DEFAULT_SETTINGS, type AppSettings, type DictionaryEntry, type OverlayState, type Snippet } from '@shared/types'
import type { TextCleaner } from '../cleanup/groq-text-cleaner'
import type { CleanupContext } from '../personalization/cleanup-prompt'
import { AudioFiles } from '../storage/audio-files'
import { TriggerInterpreter, MIDDLE_MOUSE_BUTTON } from '../triggers/trigger-interpreter'
import { openDatabase } from '../storage/database'
import { HistoryStore } from '../storage/history-store'
import { MissingApiKeyError, type Transcriber } from '../transcription/transcriber'
import { OverlayPresenter } from '../windows/overlay-presenter'
import { CONNECTION_FAILED_MESSAGE, DictationController, MAX_DURATION_MS, NO_SPEECH_MESSAGE, type AnswerCapture, type PasteOptions, type Personalization, type RecordedAudio } from './dictation-controller'
import type { CapturedAnswer } from '../practice/practice-capture'

interface HarnessOptions {
  audio?: RecordedAudio
  transcribe?: Transcriber['transcribe']
  settings?: Partial<AppSettings>
  recorderStartError?: Error
  startGate?: Promise<void>
  cleaner?: TextCleaner
  failAudioSave?: boolean
  onSessionEnded?: () => void
  personalization?: Personalization
  personalizationError?: Error
  busyElsewhere?: () => boolean
  capture?: AnswerCapture
}

function createHarness(options: HarnessOptions = {}) {
  const history = new HistoryStore(openDatabase(':memory:'))
  const directory = mkdtempSync(join(tmpdir(), 'transcriptor-controller-'))
  const audioFiles = options.failAudioSave
    ? new (class extends AudioFiles {
        override save(): string {
          throw new Error('disk full')
        }
      })(directory)
    : new AudioFiles(directory)
  const pasted: string[] = []
  const pasteOptions: Array<PasteOptions | undefined> = []
  const overlay: OverlayState[] = []
  const timers: Array<{ callback: () => void; ms: number; cancelled: boolean }> = []
  const counts = { recorderStarts: 0, recorderStops: 0, sessionsEnded: 0 }
  const setTimer = (callback: () => void, ms: number): (() => void) => {
    const timer = { callback, ms, cancelled: false }
    timers.push(timer)
    return () => {
      timer.cancelled = true
    }
  }
  const presenter = new OverlayPresenter((state) => void overlay.push(state), setTimer)

  const controller = new DictationController({
    recorder: {
      start: async () => {
        counts.recorderStarts++
        await options.startGate
        if (options.recorderStartError) throw options.recorderStartError
      },
      stop: async () => {
        counts.recorderStops++
        return options.audio ?? { wav: Buffer.from('fake-wav'), durationMs: 3000 }
      }
    },
    transcriber: { transcribe: options.transcribe ?? (async () => ({ text: 'é então tipo olá mundo', engine: 'groq' })) },
    cleaner: options.cleaner ?? { clean: async () => 'Então, olá mundo.' },
    paster: {
      paste: async (text, options) => {
        pasted.push(text)
        pasteOptions.push(options)
      }
    },
    history,
    audioFiles,
    getSettings: () => ({ ...DEFAULT_SETTINGS, ...options.settings }),
    getPersonalization: () => {
      if (options.personalizationError) throw options.personalizationError
      return options.personalization ?? { entries: [], snippets: [] }
    },
    isBusyElsewhere: options.busyElsewhere ?? (() => false),
    capture: options.capture,
    overlay: presenter,
    onHistoryChanged: () => undefined,
    onSessionEnded: () => {
      counts.sessionsEnded++
      options.onSessionEnded?.()
    },
    now: () => new Date('2026-11-10T14:00:00.000Z'),
    setTimer
  })
  return { controller, history, pasted, pasteOptions, overlay, timers, counts }
}

type Harness = ReturnType<typeof createHarness>

async function dictate(harness: Harness): Promise<void> {
  await harness.controller.start()
  await harness.controller.stop()
}

const failing: Transcriber['transcribe'] = async () => {
  throw new Error('network down')
}

function entry(phrase: string, replacement: string | null = null): DictionaryEntry {
  return { id: 1, phrase, replacement, source: 'manual', createdAt: '2026-11-10T00:00:00.000Z', updatedAt: '2026-11-10T00:00:00.000Z' }
}

function snippet(trigger: string, expansion: string): Snippet {
  return { id: 1, trigger, expansion, source: 'manual', createdAt: '2026-11-10T00:00:00.000Z', updatedAt: '2026-11-10T00:00:00.000Z' }
}

describe('successful dictation', () => {
  it('pastes the cleaned text', async () => {
    const harness = createHarness()
    await dictate(harness)
    expect(harness.pasted).toEqual(['Então, olá mundo.'])
  })

  it('leaves the dictated text in the clipboard after pasting', async () => {
    const harness = createHarness()
    await dictate(harness)
    expect(harness.pasteOptions).toEqual([{ keepInClipboard: true }])
  })

  it('saves the dictation as done with its word count', async () => {
    const harness = createHarness()
    await dictate(harness)
    expect(harness.history.list('')[0]).toMatchObject({ status: 'done', finalText: 'Então, olá mundo.', wordCount: 3 })
  })

  it('pastes the raw transcript when cleanup is disabled', async () => {
    const harness = createHarness({ settings: { cleanupEnabled: false } })
    await dictate(harness)
    expect(harness.pasted).toEqual(['é então tipo olá mundo'])
  })

  it('does not paste an empty transcript', async () => {
    const harness = createHarness({ transcribe: async () => ({ text: '', engine: 'groq' }), settings: { cleanupEnabled: false } })
    await dictate(harness)
    expect(harness.pasted).toEqual([])
  })
})

describe('short and overlapping recordings', () => {
  it('discards recordings shorter than half a second', async () => {
    const harness = createHarness({ audio: { wav: Buffer.from('x'), durationMs: 300 } })
    await dictate(harness)
    expect(harness.history.list('')).toEqual([])
    expect(harness.overlay.at(-1)).toEqual({ kind: 'hidden' })
  })

  it('ignores start while already recording', async () => {
    const harness = createHarness()
    await harness.controller.start()
    await harness.controller.start()
    expect(harness.counts.recorderStarts).toBe(1)
  })

  it('stops automatically at the maximum length', async () => {
    const harness = createHarness()
    await harness.controller.start()
    harness.timers.find((timer) => timer.ms === MAX_DURATION_MS)?.callback()
    await vi.waitFor(() => expect(harness.counts.recorderStops).toBe(1))
  })
})

describe('failures', () => {
  it('marks the dictation as failed and does not paste', async () => {
    const harness = createHarness({ transcribe: failing })
    await dictate(harness)
    expect(harness.history.list('')[0]?.status).toBe('failed')
    expect(harness.pasted).toEqual([])
  })

  it('points to settings when the API key is missing', async () => {
    const harness = createHarness({
      transcribe: async () => {
        throw new MissingApiKeyError()
      }
    })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error', action: 'open-settings' })
  })

  it('shows a microphone error when recording cannot start', async () => {
    const harness = createHarness({ recorderStartError: new Error('no device') })
    await harness.controller.start()
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error' })
    expect(harness.controller.currentPhase).toBe('idle')
  })
})

describe('retry', () => {
  it('re-transcribes a failed dictation from its saved audio', async () => {
    let attempts = 0
    const harness = createHarness({
      transcribe: async () => {
        attempts++
        if (attempts === 1) throw new Error('network down')
        return { text: 'segunda tentativa', engine: 'groq' }
      }
    })
    await dictate(harness)
    const failed = harness.history.list('')[0]
    const retried = await harness.controller.retry(failed?.id ?? -1)
    expect(retried).toMatchObject({ status: 'done', finalText: 'Então, olá mundo.' })
  })
})

function deferred(): { promise: Promise<void>; release: () => void } {
  let release: () => void = () => undefined
  const promise = new Promise<void>((resolve) => {
    release = resolve
  })
  return { promise, release }
}

describe('start and stop races', () => {
  it('leaves the controller idle when stop arrives while the recorder is still starting', async () => {
    const gate = deferred()
    const harness = createHarness({ startGate: gate.promise })
    const starting = harness.controller.start()
    await harness.controller.stop()
    expect(harness.counts.recorderStops).toBe(0)
    gate.release()
    expect(await starting).toBe(false)
    expect(harness.controller.currentPhase).toBe('idle')
    expect(harness.overlay.some((state) => state.kind === 'recording')).toBe(false)
    expect(harness.timers.some((timer) => timer.ms === MAX_DURATION_MS)).toBe(false)
  })

  it('reports whether recording actually started', async () => {
    const harness = createHarness()
    expect(await harness.controller.start()).toBe(true)
    expect(await harness.controller.start()).toBe(false)
  })

  it('lets the next toggle press start after a start was ignored while processing', async () => {
    const gate = deferred()
    let interpreter: TriggerInterpreter | undefined
    const harness = createHarness({
      transcribe: async () => {
        await gate.promise
        return { text: 'olá', engine: 'groq' }
      },
      onSessionEnded: () => interpreter?.reset()
    })
    interpreter = new TriggerInterpreter({ middleMouseToggle: true, holdCombo: null, toggleCombo: null, cancelKey: null }, (event) => {
      void (event === 'start' ? harness.controller.start() : harness.controller.stop())
    })
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('recording'))
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('processing'))
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    gate.release()
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('idle'))
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('recording'))
  })
})

describe('failure handling', () => {
  it('pastes the raw transcript when cleanup throws', async () => {
    const harness = createHarness({
      cleaner: {
        clean: async () => {
          throw new Error('cleanup down')
        }
      }
    })
    await dictate(harness)
    expect(harness.pasted).toEqual(['é então tipo olá mundo'])
  })

  it('does not claim the dictation is in history when the audio cannot be saved', async () => {
    const harness = createHarness({ failAudioSave: true })
    await dictate(harness)
    const last = harness.overlay.at(-1)
    expect(last).toMatchObject({ kind: 'error' })
    expect(JSON.stringify(last)).not.toMatch(/history/i)
    expect(harness.history.list('')[0]?.status).toBe('failed')
  })

  it('points to settings when the API key is rejected', async () => {
    const harness = createHarness({
      transcribe: async () => {
        throw new Groq.AuthenticationError(401, {}, 'bad key', new Headers())
      }
    })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error', action: 'open-settings' })
  })

  it('says the connection failed when Groq cannot be reached', async () => {
    const harness = createHarness({
      transcribe: async () => {
        throw new Groq.APIConnectionError({ message: 'Connection error.' })
      }
    })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error', message: CONNECTION_FAILED_MESSAGE })
  })

  it('says the connection failed when Groq times out', async () => {
    const harness = createHarness({
      transcribe: async () => {
        throw new Groq.APIConnectionTimeoutError()
      }
    })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error', message: CONNECTION_FAILED_MESSAGE })
  })

  it('cancels a pending hide when a newer overlay state is shown', async () => {
    let attempts = 0
    const harness = createHarness({
      transcribe: async () => {
        attempts++
        if (attempts === 1) throw new Error('network down')
        return { text: 'olá', engine: 'groq' }
      }
    })
    await dictate(harness)
    const errorHide = harness.timers.find((timer) => timer.ms !== MAX_DURATION_MS)
    await dictate(harness)
    expect(errorHide?.cancelled).toBe(true)
  })
})

describe('retry guards', () => {
  it('refuses to retry while a recording is in progress', async () => {
    const harness = createHarness({ transcribe: failing })
    await dictate(harness)
    const failed = harness.history.list('')[0]
    await harness.controller.start()
    await expect(harness.controller.retry(failed?.id ?? -1)).rejects.toThrow(/finish the current dictation/i)
  })

  it('refuses a second retry of the same dictation while one is running', async () => {
    const gate = deferred()
    let attempts = 0
    const harness = createHarness({
      transcribe: async () => {
        attempts++
        if (attempts === 1) throw new Error('network down')
        await gate.promise
        return { text: 'ok', engine: 'groq' }
      }
    })
    await dictate(harness)
    const id = harness.history.list('')[0]?.id ?? -1
    const first = harness.controller.retry(id)
    await expect(harness.controller.retry(id)).rejects.toThrow(/already/i)
    gate.release()
    await first
  })
})

describe('personalization', () => {
  it('passes the dictionary words to the transcriber as a prompt', async () => {
    let prompt: string | undefined
    const harness = createHarness({
      personalization: { entries: [entry('Supabase')], snippets: [] },
      transcribe: async (_wav, options) => {
        prompt = options.prompt
        return { text: 'oi', engine: 'groq' }
      }
    })
    await dictate(harness)
    expect(prompt).toBe('Supabase')
  })

  it('passes the style, vocabulary and snippet triggers to the cleaner', async () => {
    const contexts: CleanupContext[] = []
    const harness = createHarness({
      settings: { style: 'formal' },
      personalization: { entries: [entry('Supabase')], snippets: [snippet('my email address', 'alex@example.com')] },
      cleaner: {
        clean: async (raw, context) => {
          contexts.push(context)
          return raw
        }
      }
    })
    await dictate(harness)
    expect(contexts).toEqual([{ style: 'formal', vocabulary: ['Supabase'], snippetTriggers: ['my email address'] }])
  })

  it('expands snippets in the cleaned text', async () => {
    const harness = createHarness({
      personalization: { entries: [], snippets: [snippet('my email address', 'alex@example.com')] },
      cleaner: { clean: async () => 'Mande no my email address.' }
    })
    await dictate(harness)
    expect(harness.pasted).toEqual(['Mande no alex@example.com.'])
  })

  it('applies text rules when cleanup is disabled', async () => {
    const harness = createHarness({
      settings: { cleanupEnabled: false },
      personalization: { entries: [entry('Supabase')], snippets: [] },
      transcribe: async () => ({ text: 'usamos supabase', engine: 'groq' })
    })
    await dictate(harness)
    expect(harness.pasted).toEqual(['usamos Supabase'])
  })

  it('keeps the transcription unchanged as the raw text', async () => {
    const harness = createHarness({
      settings: { cleanupEnabled: false },
      personalization: { entries: [entry('Supabase')], snippets: [] },
      transcribe: async () => ({ text: 'usamos supabase', engine: 'groq' })
    })
    await dictate(harness)
    expect(harness.history.list('')[0]?.rawText).toBe('usamos supabase')
  })

  it('pastes the text without personalization when it cannot be loaded', async () => {
    const harness = createHarness({ personalizationError: new Error('database locked') })
    await dictate(harness)
    expect(harness.pasted).toEqual(['Então, olá mundo.'])
  })

  it('applies text rules when the cleaner throws', async () => {
    const harness = createHarness({
      personalization: { entries: [entry('Supabase')], snippets: [] },
      transcribe: async () => ({ text: 'usamos supabase', engine: 'groq' }),
      cleaner: {
        clean: async () => {
          throw new Error('cleanup down')
        }
      }
    })
    await dictate(harness)
    expect(harness.pasted).toEqual(['usamos Supabase'])
  })

  it('sends no prompt with an empty dictionary', async () => {
    let options: { prompt?: string } | undefined
    const harness = createHarness({
      transcribe: async (_wav, received) => {
        options = received
        return { text: 'oi', engine: 'groq' }
      }
    })
    await dictate(harness)
    expect(options?.prompt).toBeUndefined()
  })
})

describe('while a transform runs', () => {
  it('refuses to start recording', async () => {
    const harness = createHarness({ busyElsewhere: () => true })
    expect([await harness.controller.start(), harness.counts.recorderStarts]).toEqual([false, 0])
  })

  it('ends the trigger session when it refuses', async () => {
    const harness = createHarness({ busyElsewhere: () => true })
    await harness.controller.start()
    expect(harness.counts.sessionsEnded).toBe(1)
  })
})

function fakeCapture(
  language: string | null,
  accepts = true,
  deliverError: Error | null = null
): { capture: AnswerCapture; delivered: CapturedAnswer[]; counts: { releases: number } } {
  const delivered: CapturedAnswer[] = []
  const counts = { releases: 0 }
  let claimed = false
  const capture: AnswerCapture = {
    claim: () => {
      if (language === null) return null
      claimed = true
      return { language }
    },
    deliver: (answer) => {
      claimed = false
      if (deliverError !== null) throw deliverError
      delivered.push(answer)
      return accepts
    },
    release: () => {
      if (claimed) counts.releases++
      claimed = false
    }
  }
  return { capture, delivered, counts }
}

describe('answering a practice question', () => {
  it('transcribes with the language of the armed set', async () => {
    let language: string | null = null
    const { capture } = fakeCapture('en')
    const harness = createHarness({
      capture,
      transcribe: async (_wav, options) => {
        language = options.language
        return { text: 'hello there', engine: 'groq' }
      }
    })
    await dictate(harness)
    expect(language).toBe('en')
  })

  it('delivers the raw text instead of pasting', async () => {
    const { capture, delivered } = fakeCapture('pt')
    const harness = createHarness({ capture })
    await dictate(harness)
    expect(harness.pasted).toEqual([])
    expect(delivered[0]).toMatchObject({ rawText: 'é então tipo olá mundo', durationMs: 3000 })
  })

  it('pastes when the answer was cancelled during recording', async () => {
    const { capture } = fakeCapture('pt', false)
    const harness = createHarness({ capture })
    await dictate(harness)
    expect(harness.pasted).toEqual(['Então, olá mundo.'])
  })

  it('pastes as before when nothing is armed', async () => {
    const { capture } = fakeCapture(null)
    const harness = createHarness({ capture })
    await dictate(harness)
    expect(harness.pasted).toEqual(['Então, olá mundo.'])
  })

  it('releases the capture when transcription fails', async () => {
    const { capture, counts } = fakeCapture('pt')
    const harness = createHarness({ capture, transcribe: failing })
    await dictate(harness)
    expect(counts.releases).toBe(1)
  })

  it('releases the capture for a recording that is too short', async () => {
    const { capture, counts } = fakeCapture('pt')
    const harness = createHarness({ capture, audio: { wav: Buffer.from('x'), durationMs: 200 } })
    await dictate(harness)
    expect(counts.releases).toBe(1)
  })

  it('shows an error without pasting when saving the answer fails', async () => {
    const { capture } = fakeCapture('pt', true, new Error('database locked'))
    const harness = createHarness({ capture })
    await dictate(harness)
    expect(harness.pasted).toEqual([])
    expect(harness.overlay.at(-1)).toMatchObject({ kind: 'error', message: 'Could not save your answer — the text is in your history' })
  })

  it('never sends a retry to practice', async () => {
    const { capture, delivered } = fakeCapture('pt')
    const harness = createHarness({ capture, transcribe: failing })
    await dictate(harness)
    const id = harness.history.list('')[0]?.id ?? 0
    await harness.controller.retry(id).catch(() => undefined)
    expect(delivered).toEqual([])
  })
})

describe('silent audio and vocabulary echoes', () => {
  // A short burst at the start, then silence: what a cough or a click before nothing is said looks like.
  const quietWav = (amplitude: number, burstSamples = 32_000): Buffer => {
    const samples = new Float32Array(32_000)
    for (let index = 0; index < burstSamples; index++) samples[index] = amplitude * Math.sin(index / 10)
    return Buffer.from(encodeWav(samples, 16_000))
  }

  it('does not transcribe a silent recording', async () => {
    let calls = 0
    const harness = createHarness({
      audio: { wav: quietWav(0.001), durationMs: 2000 },
      transcribe: async () => {
        calls++
        return { text: 'Gravatá', engine: 'groq' }
      }
    })
    await dictate(harness)
    expect(calls).toBe(0)
  })

  it('warns that no speech was heard on a silent recording', async () => {
    const harness = createHarness({ audio: { wav: quietWav(0.001), durationMs: 2000 } })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'error', message: NO_SPEECH_MESSAGE, action: null })
  })

  it('warns that no speech was heard when the transcript is a hint echo', async () => {
    const harness = createHarness({
      audio: { wav: quietWav(0.025, 6400), durationMs: 2000 },
      transcribe: async () => ({ text: 'Gravatá, FullStack.', engine: 'groq' }),
      personalization: { entries: [entry('Gravatá'), entry('fullstack', 'FullStack')], snippets: [] }
    })
    await dictate(harness)
    expect(harness.overlay.at(-1)).toEqual({ kind: 'error', message: NO_SPEECH_MESSAGE, action: null })
  })

  it('does not paste a quiet transcript made only of dictionary words', async () => {
    const harness = createHarness({
      audio: { wav: quietWav(0.025, 6400), durationMs: 2000 },
      transcribe: async () => ({ text: 'Gravatá, FullStack.', engine: 'groq' }),
      personalization: { entries: [entry('Gravatá'), entry('fullstack', 'FullStack')], snippets: [] }
    })
    await dictate(harness)
    expect(harness.pasted).toEqual([])
  })

  it('sends Whisper the audio without the quiet tail after speech', async () => {
    const samples = new Float32Array(16_000 * 12)
    for (let index = 0; index < 16_000 * 2; index++) samples[index] = 0.3 * Math.sin(index / 10)
    let sentSeconds = 0
    const harness = createHarness({
      audio: { wav: Buffer.from(encodeWav(samples, 16_000)), durationMs: 12_000 },
      transcribe: async (wav) => {
        sentSeconds = wav.readUInt32LE(40) / 2 / 16_000
        return { text: 'olá mundo', engine: 'groq' }
      }
    })
    await dictate(harness)
    expect(sentSeconds).toBeCloseTo(3, 1)
  })
})

describe('cancelling with Esc', () => {
  it('discards the recording without transcribing or pasting', async () => {
    let transcribed = 0
    const harness = createHarness({
      transcribe: async () => {
        transcribed++
        return { text: 'olá', engine: 'groq' }
      }
    })
    await harness.controller.start()
    await harness.controller.cancel()
    expect(transcribed).toBe(0)
    expect(harness.pasted).toEqual([])
  })

  it('saves nothing to history', async () => {
    const harness = createHarness()
    await harness.controller.start()
    await harness.controller.cancel()
    expect(harness.history.list('')).toEqual([])
  })

  it('stops the recorder and ends the trigger session', async () => {
    const harness = createHarness()
    await harness.controller.start()
    await harness.controller.cancel()
    expect(harness.counts).toMatchObject({ recorderStops: 1, sessionsEnded: 1 })
  })

  it('shows the cancelled pill for one second', async () => {
    const harness = createHarness()
    await harness.controller.start()
    await harness.controller.cancel()
    expect(harness.overlay.at(-1)).toEqual({ kind: 'cancelled' })
    expect(harness.timers.at(-1)?.ms).toBe(1_000)
  })

  it('returns to idle so the next dictation can start', async () => {
    const harness = createHarness()
    await harness.controller.start()
    await harness.controller.cancel()
    expect(await harness.controller.start()).toBe(true)
  })

  it('releases a practice capture claim', async () => {
    const { capture, counts } = fakeCapture('pt')
    const harness = createHarness({ capture })
    await harness.controller.start()
    await harness.controller.cancel()
    expect(counts.releases).toBe(1)
  })

  it('ignores the cancel while idle', async () => {
    const harness = createHarness()
    expect(await harness.controller.cancel()).toBe(false)
    expect(harness.counts).toMatchObject({ recorderStops: 0, sessionsEnded: 0 })
  })

  it('ignores the cancel while processing', async () => {
    const gate = deferred()
    const harness = createHarness({
      transcribe: async () => {
        await gate.promise
        return { text: 'olá', engine: 'groq' }
      }
    })
    await harness.controller.start()
    const stopping = harness.controller.stop()
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('processing'))
    const cancelled = await harness.controller.cancel()
    gate.release()
    await stopping
    expect(cancelled).toBe(false)
    expect(harness.pasted).toEqual(['Então, olá mundo.'])
  })

  it('cancels through the Esc key of the trigger interpreter', async () => {
    let interpreter: TriggerInterpreter | undefined
    const harness = createHarness({ onSessionEnded: () => interpreter?.reset() })
    interpreter = new TriggerInterpreter({ middleMouseToggle: true, holdCombo: null, toggleCombo: null, cancelKey: 1 }, (event) => {
      if (event === 'start') void harness.controller.start()
      else if (event === 'stop') void harness.controller.stop()
      else void harness.controller.cancel()
    })
    interpreter.mouseDown(MIDDLE_MOUSE_BUTTON)
    await vi.waitFor(() => expect(harness.controller.currentPhase).toBe('recording'))
    interpreter.keyDown(1)
    await vi.waitFor(() => expect(harness.overlay.at(-1)).toEqual({ kind: 'cancelled' }))
    expect(harness.history.list('')).toEqual([])
  })
})
