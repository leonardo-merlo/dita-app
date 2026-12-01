import { describe, expect, it } from 'vitest'
import { sanitizeSettingsPatch } from './sanitize-settings'

describe('sanitizeSettingsPatch', () => {
  it('keeps valid values', () => {
    const patch = { holdHotkey: 'off', toggleHotkey: 'right-alt', retentionDays: 30, language: 'en', cleanupEnabled: false }
    expect(sanitizeSettingsPatch(patch)).toEqual(patch)
  })

  it('drops an invalid hotkey', () => {
    expect(sanitizeSettingsPatch({ holdHotkey: 'ctrl-q', language: 'en' })).toEqual({ language: 'en' })
  })

  it.each([0, 1.5, 366, '7', null])('drops retentionDays %s', (value) => {
    expect(sanitizeSettingsPatch({ retentionDays: value })).toEqual({})
  })

  it('drops empty and oversized strings', () => {
    expect(sanitizeSettingsPatch({ language: '', cleanupModel: 'x'.repeat(201) })).toEqual({})
  })

  it('allows an empty microphone id meaning the default device', () => {
    expect(sanitizeSettingsPatch({ microphoneId: '' })).toEqual({ microphoneId: '' })
  })

  it('drops non-boolean values for boolean fields', () => {
    expect(sanitizeSettingsPatch({ launchOnStartup: 'yes', middleMouseToggle: 1 })).toEqual({})
  })

  it.each([null, undefined, 'x', 5, [1]])('ignores a non-object patch %s', (value) => {
    expect(sanitizeSettingsPatch(value)).toEqual({})
  })

  it('drops unknown keys', () => {
    expect(sanitizeSettingsPatch({ other: 1 })).toEqual({})
  })

  it.each(['formal', 'casual', 'veryCasual'])('keeps the style %s', (style) => {
    expect(sanitizeSettingsPatch({ style })).toEqual({ style })
  })

  it.each(['neutral', 'loud', '', 3, 'toString'])('drops the unknown style %s', (style) => {
    expect(sanitizeSettingsPatch({ style })).toEqual({})
  })

  it('keeps a transform model id', () => {
    expect(sanitizeSettingsPatch({ transformModel: 'openai/gpt-oss-120b' })).toEqual({ transformModel: 'openai/gpt-oss-120b' })
  })

  it('drops an empty transform model', () => {
    expect(sanitizeSettingsPatch({ transformModel: '' })).toEqual({})
  })

  it('keeps a valid coach model', () => {
    expect(sanitizeSettingsPatch({ coachModel: 'openai/gpt-oss-120b' })).toEqual({ coachModel: 'openai/gpt-oss-120b' })
  })

  it('drops an empty coach model', () => {
    expect(sanitizeSettingsPatch({ coachModel: '' })).toEqual({})
  })

  it('keeps a valid filler list and typing speed', () => {
    expect(sanitizeSettingsPatch({ fillerWords: ['tipo', 'na verdade'], typingWpm: 55 })).toEqual({
      fillerWords: ['tipo', 'na verdade'],
      typingWpm: 55
    })
  })

  it('drops a filler list with duplicates', () => {
    expect(sanitizeSettingsPatch({ fillerWords: ['né', 'ne'] })).toEqual({})
  })

  it('drops an out-of-range typing speed', () => {
    expect(sanitizeSettingsPatch({ typingWpm: 500 })).toEqual({})
  })
})

describe('appearance settings', () => {
  it('keeps a valid theme and app language', () => {
    expect(sanitizeSettingsPatch({ theme: 'light', interfaceLanguage: 'pt' })).toEqual({ theme: 'light', interfaceLanguage: 'pt' })
  })

  it('drops an unknown theme and app language', () => {
    expect(sanitizeSettingsPatch({ theme: 'blue', interfaceLanguage: 'fr' })).toEqual({})
  })
})
