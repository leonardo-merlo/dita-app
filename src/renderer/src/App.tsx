import { useEffect, useState, type JSX } from 'react'
import { DictationScreen } from '@renderer/components/dictation/dictation-screen'
import { DictionaryScreen } from '@renderer/components/dictionary/dictionary-screen'
import { CoachScreen } from '@renderer/components/coach/coach-screen'
import { InsightsScreen } from '@renderer/components/insights/insights-screen'
import { NotetakerScreen } from '@renderer/components/notetaker/notetaker-screen'
import { PracticeScreen } from '@renderer/components/practice/practice-screen'
import { Sidebar, type Screen } from '@renderer/components/layout/sidebar'
import { SettingsScreen } from '@renderer/components/settings/settings-screen'
import { SnippetsScreen } from '@renderer/components/snippets/snippets-screen'
import { TransformsScreen } from '@renderer/components/transforms/transforms-screen'
import { PreferencesProvider } from '@renderer/i18n/preferences'

const SCREENS: Record<Screen, () => JSX.Element> = {
  dictation: DictationScreen,
  notetaker: NotetakerScreen,
  dictionary: DictionaryScreen,
  insights: InsightsScreen,
  coach: CoachScreen,
  practice: PracticeScreen,
  snippets: SnippetsScreen,
  transforms: TransformsScreen,
  settings: SettingsScreen
}

export function App(): JSX.Element {
  const [screen, setScreen] = useState<Screen>('dictation')

  useEffect(() => window.transcriptor.navigation.onOpenSettings(() => setScreen('settings')), [])
  useEffect(() => window.transcriptor.navigation.onOpenNotetaker(() => setScreen('notetaker')), [])

  const Current = SCREENS[screen]
  return (
    <PreferencesProvider>
      <div className="flex h-screen bg-background text-foreground">
        <Sidebar current={screen} onNavigate={setScreen} />
        <main data-testid="main-scroll" className="min-w-0 flex-1 overflow-y-auto px-10 py-9">
          <Current />
        </main>
      </div>
    </PreferencesProvider>
  )
}
