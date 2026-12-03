import { useState, type JSX, type ReactNode } from 'react'
import type { InterfaceLanguage } from '@shared/types'
import { usePreferences } from '@renderer/i18n/preferences'
import { readCollapsedGroups, toggleGroup, writeCollapsedGroups, type NavGroup } from '@renderer/lib/collapsed-nav-groups'
import { cn } from '@renderer/lib/cn'
import { DitaLogo } from './dita-logo'
import { NavIcons } from './icons'
import { BrazilFlag, UnitedStatesFlag } from './language-flags'
import { UpdatePill } from './update-pill'

export type Screen = 'dictation' | 'notetaker' | 'dictionary' | 'snippets' | 'transforms' | 'insights' | 'coach' | 'practice' | 'settings'

type NavScreen = Exclude<Screen, 'settings'>

const NAV_GROUPS: Array<{ key: NavGroup; screens: NavScreen[] }> = [
  { key: 'dictationGroup', screens: ['dictation', 'dictionary', 'snippets', 'transforms', 'notetaker'] },
  { key: 'growthGroup', screens: ['insights', 'coach', 'practice'] }
]

const LANGUAGE_CHOICES: Array<{ value: Exclude<InterfaceLanguage, 'auto'>; label: 'portuguese' | 'english'; flag: JSX.Element }> = [
  { value: 'pt', label: 'portuguese', flag: <BrazilFlag /> },
  { value: 'en', label: 'english', flag: <UnitedStatesFlag /> }
]

interface SidebarProps {
  current: Screen
  onNavigate: (screen: Screen) => void
}

interface NavButtonProps {
  active: boolean
  label: string
  icon: JSX.Element
  onClick: () => void
  testId: string
}

function NavButton({ active, label, icon, onClick, testId }: NavButtonProps): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        active ? 'bg-surface-raised text-foreground' : 'text-muted hover:bg-surface-raised/60 hover:text-foreground'
      )}
    >
      <span className={active ? 'text-accent' : undefined}>{icon}</span>
      {label}
    </button>
  )
}

function Segmented({ label, children }: { label: string; children: ReactNode }): JSX.Element {
  return (
    <div role="group" aria-label={label} className="flex flex-1 rounded-xl border border-border bg-background p-0.5">
      {children}
    </div>
  )
}

interface SegmentButtonProps {
  active: boolean
  label: string
  onClick: () => void
  testId: string
  children: ReactNode
}

function SegmentButton({ active, label, onClick, testId, children }: SegmentButtonProps): JSX.Element {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      aria-pressed={active}
      title={label}
      onClick={onClick}
      className={cn(
        'flex h-7 flex-1 items-center justify-center rounded-[10px] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        active ? 'bg-surface-raised text-foreground' : 'text-muted hover:text-foreground'
      )}
    >
      {children}
    </button>
  )
}

function Chevron({ collapsed }: { collapsed: boolean }): JSX.Element {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn('size-3.5 shrink-0 transition-transform', collapsed && '-rotate-90')}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

export function Sidebar({ current, onNavigate }: SidebarProps): JSX.Element {
  const { t, language, theme, setInterfaceLanguage, setTheme } = usePreferences()
  const [collapsed, setCollapsed] = useState<NavGroup[]>(readCollapsedGroups)

  const toggle = (group: NavGroup): void => {
    const next = toggleGroup(collapsed, group)
    setCollapsed(next)
    writeCollapsedGroups(next)
  }
  return (
    <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-sidebar px-3 py-5">
      <div data-testid="app-brand" className="mb-7 flex items-center gap-2.5 px-2">
        <DitaLogo className="size-8 rounded-[9px] ring-1 ring-white/10" />
        <span className="font-[family-name:var(--font-display)] text-xl font-bold tracking-tight">Dita</span>
      </div>
      <nav aria-label={t.nav.mainNavigation} className="flex flex-col gap-0.5">
        {NAV_GROUPS.map(({ key, screens }) => {
          const isCollapsed = collapsed.includes(key)
          return (
            <div key={key} className="mb-4 flex flex-col gap-0.5">
              <h2 className="pb-1">
                <button
                  type="button"
                  data-testid={`nav-group-${key}`}
                  aria-expanded={!isCollapsed}
                  onClick={() => toggle(key)}
                  className="flex w-full items-center gap-1 rounded-md px-3 text-left text-xs font-semibold uppercase tracking-wider text-muted transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                >
                  {t.nav[key]}
                  <Chevron collapsed={isCollapsed} />
                </button>
              </h2>
              {!isCollapsed &&
                screens.map((screen) => (
                  <NavButton
                    key={screen}
                    testId={`nav-${screen}`}
                    active={current === screen}
                    label={t.nav[screen]}
                    icon={NavIcons[screen]}
                    onClick={() => onNavigate(screen)}
                  />
                ))}
            </div>
          )
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-3 pt-4">
        <UpdatePill />
        <div className="flex gap-2 px-1">
          <Segmented label={t.nav.theme}>
            <SegmentButton testId="theme-dark" label={t.nav.darkTheme} active={theme === 'dark'} onClick={() => setTheme('dark')}>
              {NavIcons.moon}
            </SegmentButton>
            <SegmentButton testId="theme-light" label={t.nav.lightTheme} active={theme === 'light'} onClick={() => setTheme('light')}>
              {NavIcons.sun}
            </SegmentButton>
          </Segmented>
          <Segmented label={t.nav.language}>
            {LANGUAGE_CHOICES.map((choice) => (
              <SegmentButton
                key={choice.value}
                testId={`language-${choice.value}`}
                label={t.nav[choice.label]}
                active={language === choice.value}
                onClick={() => setInterfaceLanguage(choice.value)}
              >
                {choice.flag}
              </SegmentButton>
            ))}
          </Segmented>
        </div>
        <NavButton
          testId="nav-settings"
          active={current === 'settings'}
          label={t.nav.settings}
          icon={NavIcons.settings}
          onClick={() => onNavigate('settings')}
        />
      </div>
    </aside>
  )
}
