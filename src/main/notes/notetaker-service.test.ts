import { describe, expect, it, vi } from 'vitest'
import type { NoteSegment, NotetakerState } from '@shared/notes'
import { DEFAULT_SETTINGS, type AppSettings } from '@shared/types'
import { openDatabase } from '../storage/database'
import { FakeNoteModel, FakeNoteTranscriber, FAKE_NOTE_SUMMARY, FAKE_NOTE_TITLE } from './fake-notetaker'
import type { NoteModel } from './groq-note-model'
import { NoteStore } from './note-store'
import { SUMMARY_PART_CHARS } from './note-prompt'
import { generateTitle, NOTE_IS_RECORDING_MESSAGE, NOTHING_TO_SUMMARIZE_MESSAGE, NotetakerService, type NoteCapture } from './notetaker-service'
import { encodeWav } from '@shared/wav'

const START = new Date('2026-11-18T13:00:00.000Z')
const SEGMENTS = [{ startedMs: 0, speaker: 'me' as const, text: 'Vamos revisar o projeto.' }]

function tone(): Buffer {
  const samples = new Float32Array(16_000).map((_, index) => 0.5 * Math.sin(index / 5))
  return Buffer.from(encodeWav(samples, 16_000))
}

function failingModel(): NoteModel {
  return {
    title: async () => {
      throw new Error('boom')
    },
    summarize: async () => {
      throw new Error('boom')
    },
    notesForPart: async () => {
      throw new Error('boom')
    },
    combine: async () => {
      throw new Error('boom')
    }
  }
}

function recordingModel(calls: string[]): NoteModel {
  const fake = new FakeNoteModel()
  return {
    title: () => fake.title(),
    summarize: async () => {
      calls.push('summarize')
      return FAKE_NOTE_SUMMARY
    },
    notesForPart: async (_part, _language, index, total) => {
      calls.push(`part ${index}/${total}`)
      return `notes ${index}`
    },
    combine: async (notes) => {
      calls.push(`combine ${notes.join(',')}`)
      return FAKE_NOTE_SUMMARY
    }
  }
}

function createService(options: { capture?: Partial<NoteCapture>; model?: NoteModel; hasApiKey?: boolean; settings?: AppSettings } = {}) {
  let now = START.getTime()
  const states: NotetakerState[] = []
  const segments: NoteSegment[] = []
  const store = new NoteStore(openDatabase(':memory:'))
  const capture: NoteCapture = {
    start: async () => ({ systemAudio: true }),
    pause: () => undefined,
    resume: () => undefined,
    stop: async () => undefined,
    ...options.capture
  }
  const service = new NotetakerService({
    store,
    capture,
    transcriber: new FakeNoteTranscriber(),
    model: options.model ?? new FakeNoteModel(),
    getSettings: () => options.settings ?? DEFAULT_SETTINGS,
    getInterfaceLanguage: () => 'pt',
    hasApiKey: () => options.hasApiKey ?? true,
    now: () => new Date(now),
    onState: (state) => void states.push(state),
    onSegment: (segment) => void segments.push(segment),
    onNotesChanged: () => undefined,
    log: () => undefined
  })
  const advance = (ms: number): void => {
    now += ms
  }
  return { service, store, states, segments, advance }
}

describe('naming a finished note', () => {
  it('uses the AI title', async () => {
    const title = await generateTitle({ model: new FakeNoteModel(), segments: SEGMENTS, language: 'pt', fallback: 'Nota', hasApiKey: true, log: () => undefined })
    expect(title).toBe(FAKE_NOTE_TITLE)
  })

  it('falls back to the dated title when the AI fails', async () => {
    const title = await generateTitle({ model: failingModel(), segments: SEGMENTS, language: 'pt', fallback: 'Nota de hoje', hasApiKey: true, log: () => undefined })
    expect(title).toBe('Nota de hoje')
  })

  it('falls back without calling the AI when there is no API key', async () => {
    let calls = 0
    const model: NoteModel = { ...recordingModel([]), title: async () => `${++calls}` }
    const title = await generateTitle({ model, segments: SEGMENTS, language: 'pt', fallback: 'Nota', hasApiKey: false, log: () => undefined })
    expect([title, calls]).toEqual(['Nota', 0])
  })

  it('falls back when nothing was transcribed', async () => {
    const title = await generateTitle({ model: new FakeNoteModel(), segments: [], language: 'pt', fallback: 'Nota', hasApiKey: true, log: () => undefined })
    expect(title).toBe('Nota')
  })
})

describe('recording a note', () => {
  it('saves the segments of the chunks and pushes them out', async () => {
    const { service, store, segments } = createService()
    const { noteId } = await service.start()
    service.acceptChunk({ speaker: 'me', startedMs: 0, durationMs: 1_000, wav: tone() })
    await service.stop()
    expect([segments.length, store.segments(noteId ?? 0).length]).toEqual([1, 1])
  })

  it('stops with the AI title and the recorded duration without pauses', async () => {
    const { service, store, advance } = createService()
    const { noteId } = await service.start()
    advance(10_000)
    service.pause()
    advance(60_000)
    service.resume()
    advance(5_000)
    service.acceptChunk({ speaker: 'others', startedMs: 0, durationMs: 1_000, wav: tone() })
    await service.stop()
    expect(store.get(noteId ?? 0)).toMatchObject({ title: FAKE_NOTE_TITLE, durationMs: 15_000 })
  })

  it('reports when the system audio could not be captured', async () => {
    const { service } = createService({ capture: { start: async () => ({ systemAudio: false }) } })
    expect((await service.start()).systemAudio).toBe('unavailable')
  })

  it('drops the note and reports the error when the microphone fails', async () => {
    const { service, store } = createService({
      capture: {
        start: async () => {
          throw new Error('No microphone')
        }
      }
    })
    const state = await service.start()
    expect([state.status, state.error, store.list().length]).toEqual(['idle', 'No microphone', 0])
  })

  it('refuses to delete the note being recorded', async () => {
    const { service } = createService()
    const { noteId } = await service.start()
    expect(() => service.remove(noteId)).toThrow(NOTE_IS_RECORDING_MESSAGE)
  })
})

function silence(): Buffer {
  return Buffer.from(encodeWav(new Float32Array(16_000), 16_000))
}

describe('stopping by itself', () => {
  const oneMinute = { ...DEFAULT_SETTINGS, notetakerSilenceStopMinutes: 1, notetakerMaxMinutes: 0 }

  it('stops after the silence limit passes without speech', async () => {
    const { service } = createService({ settings: oneMinute })
    await service.start()
    service.acceptChunk({ speaker: 'me', startedMs: 60_000, durationMs: 1_000, wav: silence() })
    await vi.waitFor(() => expect(service.state()).toMatchObject({ status: 'stopped', autoStopped: 'silence' }))
  })

  it('keeps recording while someone is speaking', async () => {
    const { service, segments } = createService({ settings: oneMinute })
    await service.start()
    service.acceptChunk({ speaker: 'others', startedMs: 50_000, durationMs: 1_000, wav: tone() })
    await vi.waitFor(() => expect(segments).toHaveLength(1))
    service.acceptChunk({ speaker: 'me', startedMs: 100_000, durationMs: 1_000, wav: silence() })
    expect(service.state().status).toBe('recording')
  })

  it('stops when the maximum length is reached', async () => {
    const { service } = createService({ settings: { ...DEFAULT_SETTINGS, notetakerSilenceStopMinutes: 0, notetakerMaxMinutes: 1 } })
    await service.start()
    service.acceptChunk({ speaker: 'me', startedMs: 59_000, durationMs: 1_000, wav: tone() })
    await vi.waitFor(() => expect(service.state()).toMatchObject({ status: 'stopped', autoStopped: 'limit' }))
  })

  it('never stops by itself when both limits are off', async () => {
    const { service } = createService({ settings: { ...DEFAULT_SETTINGS, notetakerSilenceStopMinutes: 0, notetakerMaxMinutes: 0 } })
    await service.start()
    service.acceptChunk({ speaker: 'me', startedMs: 10 * 60 * 60_000, durationMs: 1_000, wav: silence() })
    expect(service.state().status).toBe('recording')
  })

  it('does not mark a stop asked by the user as automatic', async () => {
    const { service } = createService()
    await service.start()
    expect((await service.stop()).autoStopped).toBeNull()
  })
})

describe('summarizing a note', () => {
  it('saves the AI summary on the note', async () => {
    const { service } = createService()
    const { noteId } = await service.start()
    service.acceptChunk({ speaker: 'me', startedMs: 0, durationMs: 1_000, wav: tone() })
    await service.stop()
    expect((await service.summarize(noteId)).summary).toEqual(FAKE_NOTE_SUMMARY)
  })

  it('summarizes a short note in one request', async () => {
    const calls: string[] = []
    const { service, store } = createService({ model: recordingModel(calls) })
    const { id } = store.create('Short', START.toISOString())
    store.addSegment(id, { startedMs: 0, speaker: 'me', text: 'curto' })
    await service.summarize(id)
    expect(calls).toEqual(['summarize'])
  })

  it('summarizes a long note part by part and then combines the notes', async () => {
    const calls: string[] = []
    const { service, store } = createService({ model: recordingModel(calls) })
    const { id } = store.create('Long', START.toISOString())
    const twoThirdsOfAPart = 'palavra '.repeat(SUMMARY_PART_CHARS / 12)
    store.addSegment(id, { startedMs: 0, speaker: 'me', text: twoThirdsOfAPart })
    store.addSegment(id, { startedMs: 60_000, speaker: 'others', text: twoThirdsOfAPart })
    await service.summarize(id)
    expect(calls).toEqual(['part 1/2', 'part 2/2', 'combine notes 1,notes 2'])
  })

  it('refuses a note without segments', async () => {
    const { service } = createService()
    const { noteId } = await service.start()
    await service.stop()
    await expect(service.summarize(noteId)).rejects.toThrow(NOTHING_TO_SUMMARIZE_MESSAGE)
  })
})

describe('recovering after a crash', () => {
  it('closes a note left open using its last segment', () => {
    const { service, store } = createService()
    const { id } = store.create('Open', '2026-11-18T10:00:00.000Z')
    store.addSegment(id, { startedMs: 30_000, speaker: 'me', text: 'x' })
    service.recoverInterrupted()
    expect(store.get(id)).toMatchObject({ endedAt: '2026-11-18T10:00:30.000Z', durationMs: 30_000 })
  })
})
