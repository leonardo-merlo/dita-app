export async function openMicrophone(deviceId: string): Promise<MediaStream> {
  const constraints = (device: string): MediaStreamConstraints => ({
    audio: {
      deviceId: device ? { exact: device } : undefined,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true
    }
  })
  try {
    return await navigator.mediaDevices.getUserMedia(constraints(deviceId))
  } catch (error) {
    const name = error instanceof DOMException ? error.name : ''
    if (deviceId && (name === 'NotFoundError' || name === 'OverconstrainedError')) {
      return navigator.mediaDevices.getUserMedia(constraints(''))
    }
    throw error
  }
}
