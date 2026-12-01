import { readFileSync } from 'node:fs'
import { Menu, Tray, nativeImage, nativeTheme, type NativeImage } from 'electron'
import type { Language } from '@shared/language'
import trayBlack from '../../resources/tray-black.png?asset'
import trayWhite from '../../resources/tray-white.png?asset'

export interface TrayActions {
  open: () => void
  quit: () => void
}

const LABELS: Record<Language, { open: string; quit: string }> = {
  en: { open: 'Open Dita', quit: 'Quit' },
  pt: { open: 'Abrir o Dita', quit: 'Sair' }
}

// The tray sits on the Windows taskbar, which follows the system theme, not the app's.
// The 32 px files are loaded at scale factor 2: 16 px on screen, sharp on high-DPI displays.
function trayIcon(): NativeImage {
  const file = nativeTheme.shouldUseDarkColorsForSystemIntegratedUI ? trayWhite : trayBlack
  return nativeImage.createFromBuffer(readFileSync(file), { scaleFactor: 2 })
}

export function setTrayLanguage(tray: Tray, actions: TrayActions, language: Language): void {
  const labels = LABELS[language]
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: labels.open, click: actions.open },
      { type: 'separator' },
      { label: labels.quit, click: actions.quit }
    ])
  )
}

export function createTray(actions: TrayActions, language: Language): Tray {
  const tray = new Tray(trayIcon())
  tray.setToolTip('Dita')
  setTrayLanguage(tray, actions, language)
  tray.on('click', actions.open)
  nativeTheme.on('updated', () => tray.setImage(trayIcon()))
  return tray
}
