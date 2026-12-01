import { createContext, useCallback, useContext, useEffect, useMemo, useState, type JSX, type ReactNode } from 'react'
import { resolveLanguage, type Language } from '@shared/language'
import { DEFAULT_SETTINGS, type InterfaceLanguage, type ThemePreference } from '@shared/types'
import { messagesFor, type Messages } from './messages'

interface Preferences {
  language: Language
  interfaceLanguage: InterfaceLanguage
  theme: ThemePreference
  t: Messages
  setInterfaceLanguage: (language: InterfaceLanguage) => void
  setTheme: (theme: ThemePreference) => void
}

const PreferencesContext = createContext<Preferences | null>(null)

function applyTheme(theme: ThemePreference): void {
  document.documentElement.dataset['theme'] = theme
}

export function PreferencesProvider({ children }: { children: ReactNode }): JSX.Element {
  const [interfaceLanguage, setInterfaceLanguageState] = useState<InterfaceLanguage>(DEFAULT_SETTINGS.interfaceLanguage)
  const [theme, setThemeState] = useState<ThemePreference>(DEFAULT_SETTINGS.theme)

  useEffect(() => {
    window.transcriptor.settings
      .get()
      .then(({ settings }) => {
        setInterfaceLanguageState(settings.interfaceLanguage)
        setThemeState(settings.theme)
      })
      .catch(() => undefined)
  }, [])

  const language = resolveLanguage(interfaceLanguage, navigator.language)

  useEffect(() => applyTheme(theme), [theme])
  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  const setInterfaceLanguage = useCallback((next: InterfaceLanguage): void => {
    setInterfaceLanguageState(next)
    void window.transcriptor.settings.update({ interfaceLanguage: next }).catch(() => undefined)
  }, [])

  const setTheme = useCallback((next: ThemePreference): void => {
    setThemeState(next)
    void window.transcriptor.settings.update({ theme: next }).catch(() => undefined)
  }, [])

  const value = useMemo(
    () => ({ language, interfaceLanguage, theme, t: messagesFor(language), setInterfaceLanguage, setTheme }),
    [language, interfaceLanguage, theme, setInterfaceLanguage, setTheme]
  )
  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>
}

export function usePreferences(): Preferences {
  const preferences = useContext(PreferencesContext)
  if (!preferences) throw new Error('usePreferences must be used inside PreferencesProvider')
  return preferences
}

export function useT(): Messages {
  return usePreferences().t
}
