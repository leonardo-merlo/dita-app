let current: { player: HTMLAudioElement; url: string } | null = null

function release(): void {
  if (!current) return
  const { player, url } = current
  current = null
  player.pause()
  URL.revokeObjectURL(url)
}

export function stopAudio(): void {
  release()
}

export async function playAudio(id: number): Promise<void> {
  release()
  const audio = await window.transcriptor.history.audio(id)
  if (!audio) throw new Error('The audio for this dictation is no longer available.')
  release()
  const url = URL.createObjectURL(new Blob([audio], { type: 'audio/wav' }))
  const player = new Audio(url)
  const entry = { player, url }
  current = entry
  const done = (): void => {
    if (current === entry) release()
    else URL.revokeObjectURL(url)
  }
  player.addEventListener('ended', done)
  player.addEventListener('error', done)
  try {
    await player.play()
  } catch (playError) {
    done()
    throw playError
  }
}
