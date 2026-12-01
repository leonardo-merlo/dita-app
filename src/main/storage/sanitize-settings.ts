import { isValidFillerList, isValidTypingWpm } from '@shared/insights'
import {
  HOTKEY_PRESET_LABELS,
  INTERFACE_LANGUAGES,
  NOTETAKER_MAX_MINUTES_OPTIONS,
  NOTETAKER_SILENCE_STOP_OPTIONS,
  THEME_PREFERENCES,
  WRITING_STYLE_LABELS,
  type AppSettings
} from '@shared/types'

const MAX_TEXT_LENGTH = 200
const MAX_PATH_LENGTH = 260

type Validators = { [K in keyof AppSettings]: (value: unknown) => boolean }

const isBoolean = (value: unknown): boolean => typeof value === 'boolean'
const isText = (value: unknown): boolean =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_TEXT_LENGTH
const isHotkey = (value: unknown): boolean =>
  value === 'off' || (typeof value === 'string' && Object.prototype.hasOwnProperty.call(HOTKEY_PRESET_LABELS, value))
const isStyle = (value: unknown): boolean =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(WRITING_STYLE_LABELS, value)

const VALIDATORS: Validators = {
  middleMouseToggle: isBoolean,
  holdHotkey: isHotkey,
  toggleHotkey: isHotkey,
  cleanupEnabled: isBoolean,
  cleanupModel: isText,
  language: isText,
  microphoneId: (value) => typeof value === 'string' && value.length <= MAX_TEXT_LENGTH,
  retentionDays: (value) => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 365,
  launchOnStartup: isBoolean,
  style: isStyle,
  transformModel: isText,
  fillerWords: isValidFillerList,
  typingWpm: isValidTypingWpm,
  coachModel: isText,
  interfaceLanguage: (value) => INTERFACE_LANGUAGES.some((language) => language === value),
  theme: (value) => THEME_PREFERENCES.some((theme) => theme === value),
  updateSourceDir: (value) => typeof value === 'string' && value.length <= MAX_PATH_LENGTH,
  notetakerSilenceStopMinutes: (value) => NOTETAKER_SILENCE_STOP_OPTIONS.some((option) => option === value),
  notetakerMaxMinutes: (value) => NOTETAKER_MAX_MINUTES_OPTIONS.some((option) => option === value)
}

export function isValidSetting(key: string, value: unknown): key is keyof AppSettings {
  return Object.prototype.hasOwnProperty.call(VALIDATORS, key) && VALIDATORS[key as keyof AppSettings](value)
}

export function sanitizeSettingsPatch(patch: unknown): Partial<AppSettings> {
  if (typeof patch !== 'object' || patch === null || Array.isArray(patch)) return {}
  const result: Partial<AppSettings> = {}
  for (const [key, value] of Object.entries(patch)) {
    if (isValidSetting(key, value)) Object.assign(result, { [key]: value })
  }
  return result
}
