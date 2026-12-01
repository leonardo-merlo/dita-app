import { encodeWav } from '@shared/wav'
import type { AudioRecorder, RecordedAudio } from './dictation/dictation-controller'

const RATE = 16_000

/** Only used when TRANSCRIPTOR_FAKE_RECORDER=1: returns 5 s of tone with a 1 s pause instead of recording the microphone. */
export class FakeRecorder implements AudioRecorder {
  async start(): Promise<void> {
    return undefined
  }

  async stop(): Promise<RecordedAudio> {
    const samples = new Float32Array(RATE * 5)
    for (let index = 0; index < samples.length; index++) {
      const inPause = index >= RATE * 2 && index < RATE * 3
      samples[index] = inPause ? 0 : 0.5 * Math.sin((2 * Math.PI * 220 * index) / RATE)
    }
    return { wav: Buffer.from(encodeWav(samples, RATE)), durationMs: 5_000 }
  }
}
