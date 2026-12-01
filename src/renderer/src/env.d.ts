import type { TranscriptorApi } from '@shared/api'

declare global {
  interface Window {
    transcriptor: TranscriptorApi
  }
}

export {}
