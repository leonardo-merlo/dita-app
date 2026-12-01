import { describe, expect, it } from 'vitest'
import { formatOffset, noteAsText } from './format-note'

const LABELS = { you: 'You', others: 'Others', summary: 'Summary', actionItems: 'Action items', transcript: 'Transcript' }
const SEGMENTS = [
  { startedMs: 0, speaker: 'me' as const, text: 'Hi' },
  { startedMs: 5_000, speaker: 'others' as const, text: 'Hello' }
]

describe('formatting a segment time', () => {
  it('shows minutes and seconds', () => {
    expect(formatOffset(65_000)).toBe('01:05')
  })

  it('adds hours for long meetings', () => {
    expect(formatOffset(3_725_000)).toBe('1:02:05')
  })
})

describe('copying a note as text', () => {
  it('writes the title and the labelled transcript', () => {
    expect(noteAsText({ title: 'Sync', summary: null, segments: SEGMENTS }, LABELS)).toBe(
      'Sync\n\nTranscript\n[00:00] You: Hi\n[00:05] Others: Hello'
    )
  })

  it('puts the summary and action items before the transcript', () => {
    const text = noteAsText({ title: 'Sync', summary: { summary: 'Done.', actionItems: ['Send it'] }, segments: [] }, LABELS)
    expect(text).toBe('Sync\n\nSummary\nDone.\n\nAction items\n- Send it')
  })
})
