import type { Translations } from '../translations'

const en = {
  recording: 'Recording',
  transcribing: 'Transcribing…',
  transforming: 'Transforming…',
  pasted: 'Pasted',
  cancelled: 'Cancelled',
  openSettings: 'Open settings'
}

export const overlay: Translations<typeof en> = {
  en,
  pt: {
    recording: 'Gravando',
    transcribing: 'Transcrevendo…',
    transforming: 'Transformando…',
    pasted: 'Colado',
    cancelled: 'Cancelado',
    openSettings: 'Abrir configurações'
  }
}
