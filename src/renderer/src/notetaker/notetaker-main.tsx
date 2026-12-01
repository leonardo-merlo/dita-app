import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../styles.css'
import { PreferencesProvider } from '../i18n/preferences'
import { NotetakerApp } from './notetaker-app'

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <PreferencesProvider>
      <NotetakerApp />
    </PreferencesProvider>
  </StrictMode>
)
