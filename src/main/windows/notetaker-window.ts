import type { BrowserWindow, Rectangle } from 'electron'
import appIcon from '../../../resources/icon.png?asset'
import { createAppWindow } from './create-app-window'

const NOTETAKER_WIDTH = 420

/** A narrow side window docked to the right edge of the given work area, at its full height. */
export function createNotetakerWindow(workArea: Rectangle): BrowserWindow {
  const width = Math.min(NOTETAKER_WIDTH, workArea.width)
  const window = createAppWindow('notetaker', {
    x: workArea.x + workArea.width - width,
    y: workArea.y,
    width,
    height: workArea.height,
    minWidth: 340,
    minHeight: 420,
    show: false,
    backgroundColor: '#0c0c0c',
    autoHideMenuBar: true,
    title: 'Dita Transcriber',
    icon: appIcon
  })
  window.once('ready-to-show', () => window.show())
  return window
}
