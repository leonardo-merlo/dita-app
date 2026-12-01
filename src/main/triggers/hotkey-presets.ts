import { UiohookKey } from 'uiohook-napi'
import type { AppSettings, HotkeyPresetId } from '@shared/types'
import type { KeyCombo, TriggerConfig } from './trigger-interpreter'

const CTRL = [UiohookKey.Ctrl, UiohookKey.CtrlRight]
const ALT = [UiohookKey.Alt, UiohookKey.AltRight]
const SHIFT = [UiohookKey.Shift, UiohookKey.ShiftRight]
const WIN = [UiohookKey.Meta, UiohookKey.MetaRight]

export const HOTKEY_PRESETS: Record<HotkeyPresetId, KeyCombo> = {
  'ctrl-win': [CTRL, WIN],
  'ctrl-alt-space': [CTRL, ALT, [UiohookKey.Space]],
  'ctrl-shift-space': [CTRL, SHIFT, [UiohookKey.Space]],
  'right-alt': [[UiohookKey.AltRight]]
}

export function toTriggerConfig(settings: AppSettings): TriggerConfig {
  return {
    middleMouseToggle: settings.middleMouseToggle,
    holdCombo: settings.holdHotkey === 'off' ? null : HOTKEY_PRESETS[settings.holdHotkey],
    toggleCombo: settings.toggleHotkey === 'off' ? null : HOTKEY_PRESETS[settings.toggleHotkey],
    cancelKey: UiohookKey.Escape
  }
}
