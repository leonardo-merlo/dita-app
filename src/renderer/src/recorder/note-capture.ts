import type { TranscriptorApi } from '@shared/api'
import type { NoteSpeaker } from '@shared/notes'
import { encodeWav } from '@shared/wav'
import { concatenate, rootMeanSquare } from './audio-samples'
import { shouldCutChunk } from './chunk-cut'
import { openMicrophone } from './open-microphone'

type NoteCaptureApi = TranscriptorApi['noteCapture']

const SAMPLE_RATE = 16_000
const BUFFER_SIZE = 4096

interface Track {
  speaker: NoteSpeaker
  stream: MediaStream
  source: MediaStreamAudioSourceNode
  processor: ScriptProcessorNode
  buffered: Float32Array[]
  bufferedSamples: number
  /** Samples already sent, which is where the buffered chunk starts. */
  sentSamples: number
}

interface Capture {
  context: AudioContext
  tracks: Track[]
  paused: boolean
}

let capture: Capture | null = null
let token = 0

function toMs(samples: number): number {
  return Math.round((samples / SAMPLE_RATE) * 1000)
}

/** The notetaker records the microphone and the system sound as two separate streams, apart from dictation. */
export function listenForNoteCapture(api: NoteCaptureApi): void {
  api.onStart((deviceId) => void start(api, deviceId))
  api.onPause(() => {
    if (!capture) return
    capture.paused = true
    for (const track of capture.tracks) flush(track, api)
  })
  api.onResume(() => {
    if (capture) capture.paused = false
  })
  api.onStop(() => stop(api))
}

async function openSystemAudio(): Promise<MediaStream | null> {
  try {
    const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
    for (const track of stream.getVideoTracks()) {
      track.stop()
      stream.removeTrack(track)
    }
    if (stream.getAudioTracks().length > 0) return stream
    stream.getTracks().forEach((track) => track.stop())
    console.error('[notetaker] system audio unavailable: no audio track')
    return null
  } catch (error) {
    console.error(`[notetaker] system audio unavailable: ${error instanceof Error ? error.message : String(error)}`)
    return null
  }
}

async function start(api: NoteCaptureApi, deviceId: string): Promise<void> {
  if (capture) {
    api.sendStarted(capture.tracks.length > 1)
    return
  }
  const myToken = ++token
  let microphone: MediaStream
  try {
    microphone = await openMicrophone(deviceId)
  } catch (error) {
    if (myToken === token) api.sendError(error instanceof Error ? error.message : String(error))
    return
  }
  const system = await openSystemAudio()
  if (myToken !== token) {
    for (const stream of [microphone, system]) stream?.getTracks().forEach((track) => track.stop())
    return
  }
  const context = new AudioContext({ sampleRate: SAMPLE_RATE })
  const current: Capture = { context, tracks: [], paused: false }
  current.tracks.push(createTrack(current, 'me', microphone, api))
  if (system) current.tracks.push(createTrack(current, 'others', system, api))
  capture = current
  api.sendStarted(system !== null)
}

function createTrack(owner: Capture, speaker: NoteSpeaker, stream: MediaStream, api: NoteCaptureApi): Track {
  const source = owner.context.createMediaStreamSource(stream)
  const processor = owner.context.createScriptProcessor(BUFFER_SIZE, 1, 1)
  const track: Track = { speaker, stream, source, processor, buffered: [], bufferedSamples: 0, sentSamples: 0 }
  processor.onaudioprocess = (event) => {
    if (owner.paused) return
    const block = new Float32Array(event.inputBuffer.getChannelData(0))
    track.buffered.push(block)
    track.bufferedSamples += block.length
    if (shouldCutChunk(toMs(track.bufferedSamples), rootMeanSquare(block))) flush(track, api)
  }
  source.connect(processor)
  processor.connect(owner.context.destination)
  return track
}

function flush(track: Track, api: NoteCaptureApi): void {
  if (track.bufferedSamples === 0) return
  const samples = concatenate(track.buffered)
  api.sendChunk(track.speaker, toMs(track.sentSamples), encodeWav(samples, SAMPLE_RATE), toMs(samples.length))
  track.sentSamples += samples.length
  track.buffered = []
  track.bufferedSamples = 0
}

function stop(api: NoteCaptureApi): void {
  token++
  const current = capture
  capture = null
  if (current) {
    for (const track of current.tracks) {
      flush(track, api)
      track.processor.onaudioprocess = null
      track.processor.disconnect()
      track.source.disconnect()
      track.stream.getTracks().forEach((mediaTrack) => mediaTrack.stop())
    }
    void current.context.close()
  }
  api.sendStopped()
}
