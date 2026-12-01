import { screen, type BrowserWindow } from 'electron'
import { IPC } from '@shared/ipc-channels'
import type { OverlayState } from '@shared/types'
import { createAppWindow } from './create-app-window'

const OVERLAY_SIZE = { width: 420, height: 56 }
const BOTTOM_MARGIN = 24

function pillBounds(point: Electron.Point): Electron.Rectangle {
  const { x, y, width, height } = screen.getDisplayNearestPoint(point).workArea
  return {
    x: Math.round(x + (width - OVERLAY_SIZE.width) / 2),
    y: y + height - OVERLAY_SIZE.height - BOTTOM_MARGIN,
    ...OVERLAY_SIZE
  }
}

export function createOverlayWindow(): BrowserWindow {
  const window = createAppWindow('overlay', {
    ...pillBounds(screen.getCursorScreenPoint()),
    show: false,
    frame: false,
    transparent: true,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    hasShadow: false,
    webPreferences: { backgroundThrottling: false }
  })
  window.setAlwaysOnTop(true, 'screen-saver')
  window.setIgnoreMouseEvents(true)
  // A transparent window that is hidden and shown again can come back without painting on Windows, which left
  // the pill invisible. The window stays shown and click-through; the page renders nothing while hidden.
  window.once('ready-to-show', () => {
    if (!window.isDestroyed()) window.showInactive()
  })
  return window
}

export function showOverlayState(window: BrowserWindow, state: OverlayState): void {
  window.webContents.send(IPC.overlayState, state)
  if (state.kind === 'hidden') {
    window.setIgnoreMouseEvents(true)
    return
  }
  window.setBounds(pillBounds(screen.getCursorScreenPoint()))
  window.setIgnoreMouseEvents(state.kind !== 'error')
  if (!window.isVisible()) window.showInactive()
  window.webContents.invalidate()
}
