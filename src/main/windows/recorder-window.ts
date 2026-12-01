import type { BrowserWindow } from 'electron'
import { createAppWindow } from './create-app-window'

export function createRecorderWindow(): BrowserWindow {
  return createAppWindow('recorder', {
    show: false,
    width: 200,
    height: 200,
    skipTaskbar: true,
    webPreferences: { backgroundThrottling: false }
  })
}
