# Dita — Brand, Redesign, Themes and Languages Implementation Plan

**Goal:** Rename the app to Dita, apply the dark/orange design from the spec to every screen, add a light theme and a Portuguese/English interface.

**Architecture:** Design tokens are CSS variables in `styles.css`, overridden under `:root[data-theme='light']`. Two new settings (`theme`, `interfaceLanguage`) go through the existing settings store and validators. A React context (`PreferencesProvider`) loads them and serves typed translation objects. Screens swap hard-coded strings for `t.<feature>.<key>` and use the shared `PageHeader`, `Card`, `SectionLabel` and `EmptyState`.

**Tech Stack:** Electron 45, electron-vite 6, React 19, TypeScript 7 strict, Tailwind 4, Vitest 5, Playwright. No new packages.

**Spec:** `docs/specs/2026-11-17-dita-brand-redesign-design.md`

Status: implemented.

---

## Rules

- No new npm packages, no `any`, no `@apply`, no `tailwind.config.js`.
- Keep every `data-testid`.
- Formatting helpers get an optional `language = 'en'` argument so existing tests stay unchanged.
- Full checks: `npm run lint`, `npm test`, `npx electron-vite build`, `npm run test:e2e`.

## Tasks

1. **Settings.** Add `InterfaceLanguage`, `ThemePreference`, their lists and defaults to `src/shared/types.ts`; validate them in `src/main/storage/sanitize-settings.ts`; add tests to `sanitize-settings.test.ts`.
2. **Language resolver.** `src/shared/language.ts` with `resolveLanguage` and `LOCALES`, plus `language.test.ts`.
3. **Tokens.** Rewrite `src/renderer/src/styles.css` with the dark and light tokens and the two font stacks.
4. **Primitives.** Restyle `Button`, `Input`, `Textarea`, `NativeSelect`, `Switch`; add `Card`, `SectionLabel`, `EmptyState`, `PageHeader`; restyle `ErrorBanner` and the settings `Section`/`Row`.
5. **i18n.** `src/renderer/src/i18n/translations.ts`, `messages/<feature>.ts` (common, nav, dictation, personalization, importer, settings, transforms, insights, coach, practice, overlay), `messages/index.ts`, `preferences.tsx`; wrap `App` in `PreferencesProvider`.
6. **Sidebar.** Logo, name, icons, theme and language switches (`theme-dark`, `theme-light`, `language-pt`, `language-en`, `app-brand`).
7. **Screens.** Translate and restyle Dictation, Dictionary, Snippets, Style, Transforms, the Wispr import dialog, Settings (new Appearance section), Insights, Coach and Practice; add `language` to the helpers in `lib/` (`group-by-day`, `format-import-result`, `format-insights`, `heatmap-months`, `format-coach`, `format-practice`, `shortcut-options`).
8. **Overlay.** Read the app language when the pill appears and translate its labels.
9. **Rename.** Window title and background, HTML titles and loading text, tray tooltip and menu (rebuilt on settings change), `electron-builder.yml` `productName` and `shortcutName`, README. Pin `userData` to `%APPDATA%\Transcriptor`.
10. **E2E.** Add `--lang=en-US` to every launch; add `e2e/appearance.spec.ts`.
11. **Verify.** Run the full checks and look at screenshots of each screen in both themes and languages.
