# Dita — Brand, Redesign, Themes and Languages (Design Spec)

Date: 2026-11-17 · Status: approved design, implemented

## Goal

Give the app a product identity. Transcriptor becomes **Dita**, and the interface follows a dark dashboard look with an orange accent, generous spacing and rounded cards, based on a chosen reference. The app gains a light theme (dark stays the default) and a Portuguese and English interface.

## Scope

In this change:

- The name Dita in the window, the sidebar, the tray, the loading screen and the installer.
- The sound-bars logo before the name at the top of the sidebar.
- New color, type, radius and spacing tokens, applied to every screen and to the UI primitives.
- A dark and a light theme, switchable from the sidebar and from Settings, saved in the settings.
- A Portuguese and an English interface, switchable from the sidebar and from Settings, saved in the settings. The default follows the Windows language.

Out of this change:

- Text written by the AI or by the main process (coach and practice feedback, error messages from transcription, import and validation) stays in English. These come from prompts and from the main process and would need their own change.
- New fonts. The CSP blocks remote fonts and no font package may be added, so the app uses the Windows 11 system font, Segoe UI Variable, in its Display and Text cuts.
- The floating overlay keeps its dark look in both themes, because it floats over other apps. Its labels follow the app language.
- The repository, the npm package name, the `window.transcriptor` API and the `TRANSCRIPTOR_*` test variables keep their names: renaming them would touch every file without changing what the user sees.

## Brand

| Item | Value |
|---|---|
| Name | Dita (from "ditar", to dictate) |
| Logo | 13 white sound bars on a black rounded square (`build/icon.svg`), drawn inline in the sidebar at 32 px |
| Voice | Short, direct labels; one-line subtitle under each page title |

## Tokens

Defined in `src/renderer/src/styles.css` as `--color-*` variables in `@theme`. The light theme redefines the same variables under `:root[data-theme='light']`, so every Tailwind utility switches with no class changes.

| Token | Dark | Light | Use |
|---|---|---|---|
| `background` | `#0c0c0c` | `#f5f4f2` | Page |
| `sidebar` | `#111111` | `#ffffff` | Sidebar |
| `surface` | `#171717` | `#ffffff` | Cards, inputs |
| `surface-raised` | `#212121` | `#efeeeb` | Hover, active nav item, empty heatmap cells |
| `border` | `#262626` | `#e4e2de` | Card and row borders |
| `border-strong` | `#333333` | `#d3d0cb` | Hover borders, switch off, empty states |
| `foreground` | `#f4f4f3` | `#151515` | Text |
| `muted` | `#8e8e8c` | `#6b6a67` | Secondary text |
| `accent` | `#f26b1d` | `#e35f12` | Primary buttons, active icon, charts, scores |
| `accent-hover` | `#ff7d33` | `#f26b1d` | Primary button hover |
| `on-accent` | `#ffffff` | `#ffffff` | Text on the accent |
| `danger` | `#f05252` | `#d63b3b` | Errors |
| `success` | `#2fbf71` | `#1f9d5a` | Success |

Type: `--font-display` (Segoe UI Variable Display) for headings, `--font-sans` (Segoe UI Variable Text) for the rest. Page titles are 26 px semibold with tight tracking; section labels are 12 px semibold uppercase; stat values are 28 px.

Shape and spacing: cards `rounded-2xl` with a 1 px border; buttons, inputs and selects `rounded-xl` and 36 px tall; rows 20 px side padding; page padding 40 × 36 px.

## Components

- `PageHeader` (`components/layout/page-header.tsx`): title, subtitle and actions on the right. Every screen uses it.
- `Card`, `SectionLabel`, `EmptyState` (`components/ui/card.tsx`).
- `DitaLogo` (`components/layout/dita-logo.tsx`) and `NavIcons` (`components/layout/icons.tsx`): hand-drawn 24 px stroke icons, no icon package.
- Sidebar: logo and name, nav items with icons (active item gets the raised surface and an orange icon), and at the bottom a theme switch (moon/sun), a PT/EN switch and Settings.
- Button `primary` is orange; `secondary` is a bordered surface; `ghost` is text only.
- Insights stat cards follow the reference's KPI cards; streaks become orange pills; hour and focus bars use rounded tops.
- Practice: the Sets/Documents switch becomes a segmented control under the page header.

## Themes and languages

- Two new settings: `theme` (`'dark' | 'light'`, default `'dark'`) and `interfaceLanguage` (`'auto' | 'pt' | 'en'`, default `'auto'`). Both are validated in `sanitize-settings.ts` like the others.
- `resolveLanguage` (`src/shared/language.ts`) turns `'auto'` into `'pt'` when the system locale starts with `pt`, otherwise `'en'`. The renderer passes `navigator.language`; the main process passes `app.getLocale()`.
- `PreferencesProvider` (`src/renderer/src/i18n/preferences.tsx`) loads both settings, sets `data-theme` and `lang` on `<html>`, and exposes `t`, `language`, `theme` and the two setters through `usePreferences()` / `useT()`.
- Translations live in `src/renderer/src/i18n/messages/<feature>.ts`, one object per language. The Portuguese object is typed as the English one, so a missing key fails the typecheck.
- Formatting helpers in `src/renderer/src/lib/` take an optional `language` argument that defaults to `'en'`, so their existing tests keep passing.
- The tray menu is rebuilt in the app language whenever the settings change.

## Rename and data

The installer's `productName` and shortcut become Dita; the `appId` stays, so the new installer replaces the old Transcriptor install instead of adding a second app. Electron would otherwise move the data folder to `%APPDATA%\Dita`; the main process pins `userData` to `%APPDATA%\Transcriptor`, so history, settings and the encrypted API key carry over.

## Testing

- Unit: `resolveLanguage`, and the new settings in `sanitize-settings`.
- E2E: a new `e2e/appearance.spec.ts` checks the brand, the dark default, and that PT and light survive a restart. Every E2E launch passes `--lang=en-US`, so `'auto'` resolves to English and the existing English assertions stay valid on a Portuguese Windows.
- Every existing `data-testid` is kept.
