import { encodeWav } from '@shared/wav'
import { concatenate, rootMeanSquare } from './audio-samples'
import { listenForNoteCapture } from './note-capture'
import { openMicrophone } from './open-microphone'

const SAMPLE_RATE = 16_000
const BUFFER_SIZE = 4096
const LEVEL_WINDOW = 512
const LEVEL_INTERVAL_MS = 1000 / 30

interface Session {
  context: AudioContext
  stream: MediaStream
  processor: ScriptProcessorNode
  analyser: AnalyserNode
  levelTimer: ReturnType<typeof setInterval>
  chunks: Float32Array[]
}

let session: Session | null = null
let token = 0
const recorder = window.transcriptor.recorder

recorder.onStart((deviceId) => void start(deviceId))
recorder.onStop(() => stop())
listenForNoteCapture(window.transcriptor.noteCapture)

async function start(deviceId: string): Promise<void> {
  if (session) {
    recorder.sendStarted()
    return
  }
  const myToken = ++token
  try {
    const stream = await openMicrophone(deviceId)
    if (myToken !== token) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    const context = new AudioContext({ sampleRate: SAMPLE_RATE })
    const source = context.createMediaStreamSource(stream)
    const processor = context.createScriptProcessor(BUFFER_SIZE, 1, 1)
    const chunks: Float32Array[] = []
    processor.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0)
      chunks.push(new Float32Array(input))
    }
    const analyser = context.createAnalyser()
    analyser.fftSize = LEVEL_WINDOW
    const levelSamples = new Float32Array(LEVEL_WINDOW)
    const levelTimer = setInterval(() => {
      analyser.getFloatTimeDomainData(levelSamples)
      recorder.sendLevel(rootMeanSquare(levelSamples))
    }, LEVEL_INTERVAL_MS)
    source.connect(analyser)
    source.connect(processor)
    processor.connect(context.destination)
    session = { context, stream, processor, analyser, levelTimer, chunks }
    recorder.sendStarted()
  } catch (error) {
    if (myToken === token) recorder.sendError(error instanceof Error ? error.message : String(error))
  }
}

function stop(): void {
  token++
  if (!session) {
    recorder.sendResult(new ArrayBuffer(0), 0)
    return
  }
  const { context, stream, processor, analyser, levelTimer, chunks } = session
  session = null
  clearInterval(levelTimer)
  analyser.disconnect()
  processor.disconnect()
  stream.getTracks().forEach((track) => track.stop())
  void context.close()

  const samples = concatenate(chunks)
  recorder.sendResult(encodeWav(samples, SAMPLE_RATE), Math.round((samples.length / SAMPLE_RATE) * 1000))
}
