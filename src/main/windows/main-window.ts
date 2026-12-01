import type { BrowserWindow } from 'electron'
import appIcon from '../../../resources/icon.png?asset'
import { createAppWindow } from './create-app-window'

export function createMainWindow(shouldReallyClose: () => boolean): BrowserWindow {
  const window = createAppWindow('index', {
    width: 1100,
    height: 760,
    minWidth: 820,
    minHeight: 560,
    backgroundColor: '#0c0c0c',
    autoHideMenuBar: true,
    title: 'Dita',
    icon: appIcon
  })
  window.on('close', (event) => {
    if (shouldReallyClose()) return
    event.preventDefault()
    window.hide()
  })
  return window
}
