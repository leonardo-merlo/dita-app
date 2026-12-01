import { DEFAULT_COACH_MODEL } from './coach'
import { DEFAULT_FILLER_WORDS, DEFAULT_TYPING_WPM } from './insights'

export type DictationStatus = 'recorded' | 'transcribed' | 'done' | 'failed'
export type Engine = 'groq' | 'local'

export interface DictationRecord {
  id: number
  createdAt: string
  durationMs: number
  audioPath: string | null
  rawText: string | null
  finalText: string | null
  engine: Engine | null
  status: DictationStatus
  error: string | null
  wordCount: number
}

export type HotkeyPresetId = 'ctrl-win' | 'ctrl-alt-space' | 'ctrl-shift-space' | 'right-alt'

export const HOTKEY_PRESET_LABELS: Record<HotkeyPresetId, string> = {
  'ctrl-win': 'Ctrl + Win',
  'ctrl-alt-space': 'Ctrl + Alt + Space',
  'ctrl-shift-space': 'Ctrl + Shift + Space',
  'right-alt': 'Right Alt'
}

export type WritingStyle = 'formal' | 'casual' | 'veryCasual'

export const WRITING_STYLE_LABELS: Record<WritingStyle, string> = {
  formal: 'Formal',
  casual: 'Casual',
  veryCasual: 'Very casual'
}

export const WRITING_STYLES = Object.keys(WRITING_STYLE_LABELS) as WritingStyle[]

export type InterfaceLanguage = 'auto' | 'pt' | 'en'
export const INTERFACE_LANGUAGES: readonly InterfaceLanguage[] = ['auto', 'pt', 'en']

export type ThemePreference = 'dark' | 'light'
export const THEME_PREFERENCES: readonly ThemePreference[] = ['dark', 'light']

export interface AppSettings {
  middleMouseToggle: boolean
  holdHotkey: HotkeyPresetId | 'off'
  toggleHotkey: HotkeyPresetId | 'off'
  cleanupEnabled: boolean
  cleanupModel: string
  language: string
  microphoneId: string
  retentionDays: number
  launchOnStartup: boolean
  style: WritingStyle
  transformModel: string
  fillerWords: string[]
  typingWpm: number
  coachModel: string
  interfaceLanguage: InterfaceLanguage
  theme: ThemePreference
  updateSourceDir: string
  /** The Transcriber stops by itself after this many minutes without speech; 0 turns it off. */
  notetakerSilenceStopMinutes: number
  /** The Transcriber stops by itself once a note is this long; 0 turns it off. */
  notetakerMaxMinutes: number
}

export const NOTETAKER_SILENCE_STOP_OPTIONS: readonly number[] = [0, 5, 10, 15, 30, 60]
export const NOTETAKER_MAX_MINUTES_OPTIONS: readonly number[] = [0, 30, 60, 120, 180, 240]

export const DEFAULT_SETTINGS: AppSettings = {
  middleMouseToggle: true,
  holdHotkey: 'ctrl-win',
  toggleHotkey: 'ctrl-alt-space',
  cleanupEnabled: true,
  cleanupModel: 'openai/gpt-oss-20b',
  language: 'pt',
  microphoneId: '',
  retentionDays: 7,
  launchOnStartup: false,
  style: 'casual',
  transformModel: 'openai/gpt-oss-120b',
  fillerWords: [...DEFAULT_FILLER_WORDS],
  typingWpm: DEFAULT_TYPING_WPM,
  coachModel: DEFAULT_COACH_MODEL,
  interfaceLanguage: 'auto',
  theme: 'dark',
  updateSourceDir: '',
  notetakerSilenceStopMinutes: 15,
  notetakerMaxMinutes: 180
}

export interface ReleaseStatus {
  currentVersion: string
  latestVersion: string | null
  state: 'idle' | 'checking' | 'up-to-date' | 'available' | 'downloading' | 'installing' | 'failed'
  error: string | null
  checkedAt: string | null
}

export interface UpdateStatus {
  sourceDir: string
  available: boolean
  state: 'idle' | 'building' | 'installing' | 'failed'
  error: string | null
  output: string
}

export interface SettingsView {
  settings: AppSettings
  hasApiKey: boolean
}

export type OverlayState =
  | { kind: 'hidden' }
  | { kind: 'recording' }
  | { kind: 'processing'; activity?: 'transform' }
  | { kind: 'done' }
  | { kind: 'cancelled' }
  | { kind: 'error'; message: string; action: 'open-settings' | null }

export interface LocalWhisperStatus {
  installed: boolean
  installing: boolean
  error: string | null
}

export interface ApiKeyTestResult {
  ok: boolean
  error: string | null
}

export type PersonalizationSource = 'manual' | 'wispr-import'

export interface DictionaryInput {
  phrase: string
  replacement: string | null
}

export interface DictionaryEntry extends DictionaryInput {
  id: number
  source: PersonalizationSource
  createdAt: string
  updatedAt: string
}

export interface SnippetInput {
  trigger: string
  expansion: string
}

export interface Snippet extends SnippetInput {
  id: number
  source: PersonalizationSource
  createdAt: string
  updatedAt: string
}

export type ImportItemStatus = 'new' | 'exists' | 'invalid'

export interface WisprWordPreview {
  key: string
  phrase: string
  replacement: string | null
  status: ImportItemStatus
  reason: string | null
}

export interface WisprSnippetPreview {
  key: string
  trigger: string
  expansion: string
  status: ImportItemStatus
  reason: string | null
}

export interface WisprTransformPreview {
  key: string
  name: string
  prompt: string
  status: ImportItemStatus
  reason: string | null
}

export interface WisprStylePreview {
  value: WritingStyle
  isCurrent: boolean
}

export interface WisprHistoryPreview {
  newCount: number
  importedCount: number
  skippedCount: number
  firstAt: string | null
  lastAt: string | null
}

export type WisprImportPreview =
  | { kind: 'not-found' }
  | { kind: 'error'; message: string }
  | {
      kind: 'ready'
      words: WisprWordPreview[]
      snippets: WisprSnippetPreview[]
      transforms: WisprTransformPreview[]
      style: WisprStylePreview | null
      history: WisprHistoryPreview | null
    }

export interface WisprImportSelection {
  wordKeys: string[]
  snippetKeys: string[]
  transformKeys: string[]
  style: boolean
  history: boolean
}

export interface WisprImportResult {
  words: number
  snippets: number
  transforms: number
  style: boolean
  history: number
}

export type TransformSource = 'manual' | 'default' | 'wispr-import'

export const TRANSFORM_SHORTCUTS = [1, 2, 3, 4, 5, 6, 7, 8, 9] as const

export function shortcutLabel(shortcut: number): string {
  return `Ctrl+Alt+${shortcut}`
}

export interface TransformInput {
  name: string
  prompt: string
  shortcut: number | null
}

export interface Transform extends TransformInput {
  id: number
  source: TransformSource
  createdAt: string
  updatedAt: string
}

export interface TransformsView {
  transforms: Transform[]
  refusedShortcuts: number[]
  hasApiKey: boolean
}

export type TransformTryResult = { ok: true; text: string } | { ok: false; error: string }

export type InsightsPeriod = '7d' | '30d' | '12m' | 'all'

export interface InsightsTotals {
  words: number
  dictations: number
  minutes: number
  wpm: number | null
  savedMinutes: number
}

export interface InsightsStreaks {
  days: number
  weeks: number
}

export type HeatmapLevel = 0 | 1 | 2 | 3 | 4

export interface HeatmapDay {
  date: string
  words: number
  level: HeatmapLevel
  future: boolean
}

export interface PeakTime {
  weekday: number
  hour: number
}

export interface FillerWordStat {
  word: string
  count: number
  per100: number
  previousPer100: number | null
  changePercent: number | null
}

export interface PhraseStat {
  phrase: string
  count: number
}

export interface WordStat {
  word: string
  count: number
}

export interface SpeechPatterns {
  rawWords: number
  fillers: FillerWordStat[]
  phrases: PhraseStat[]
  topWords: WordStat[]
  cleanup: { removedPercent: number | null; removedWords: WordStat[] }
  sentences: { averageWords: number; longPercent: number } | null
}

export interface Insights {
  period: InsightsPeriod
  totals: InsightsTotals
  streaks: InsightsStreaks
  heatmap: HeatmapDay[]
  peak: PeakTime | null
  wordsByHour: number[]
  patterns: SpeechPatterns
  importedCount: number
}

export interface InsightsView {
  insights: Insights
  wisprAvailable: boolean
}

export interface InsightsRequest {
  period: InsightsPeriod
  now: string
  fillerWords: string[]
  typingWpm: number
}

export type FocusKind = 'expression' | 'averageSentence' | 'longSentences'
export type FocusStatus = 'active' | 'done' | 'replaced'

export interface CoachSuggestion {
  youSaid: string
  tryInstead: string
  why: string
}

export interface CoachAlternative {
  expression: string
  options: string[]
}

export interface FocusOptionDraft {
  kind: FocusKind
  expression: string | null
  title: string
  why: string
}

export interface FocusOption extends FocusOptionDraft {
  baseline: number
}

export interface CoachAnswer {
  summary: string
  progress: string | null
  suggestions: CoachSuggestion[]
  alternatives: CoachAlternative[]
  tips: string[]
  focusOptions: FocusOptionDraft[]
}

export interface CoachStats {
  rawWords: number
  fillerPer100: number
  averageSentence: number | null
  longPercent: number | null
}

export interface CoachReview extends Omit<CoachAnswer, 'focusOptions'> {
  id: number
  createdAt: string
  windowStart: string
  windowEnd: string
  language: string
  model: string
  stats: CoachStats
  focusOptions: FocusOption[]
}

export interface CoachReviewDetail {
  review: CoachReview
  previousStats: CoachStats | null
}

export interface CoachReviewListItem {
  id: number
  createdAt: string
  summary: string
}

export interface CoachFocus {
  id: number
  reviewId: number | null
  kind: FocusKind
  expression: string | null
  title: string
  baseline: number
  targetPercent: number | null
  startedAt: string
  endsAt: string
  finalValue: number | null
  status: FocusStatus
}

export interface FocusDay {
  date: string
  value: number | null
  future: boolean
}

export interface FocusProgress {
  focus: CoachFocus
  targetValue: number | null
  current: number | null
  days: FocusDay[]
  dayNumber: number
}

export interface CoachView {
  latest: CoachReviewDetail | null
  focus: FocusProgress | null
  history: CoachReviewListItem[]
  canReview: boolean
  hasApiKey: boolean
  reviewing: boolean
}

export type PracticeKind = 'interview' | 'pitch'
export type PracticeLanguage = 'pt' | 'en' | 'es'
export type CriterionKey = 'clarity' | 'persuasion' | 'wording' | 'relevance' | 'delivery'
export type AttemptStatus = 'scoring' | 'done' | 'failed'

export interface PracticeSetInput {
  name: string
  kind: PracticeKind
  language: PracticeLanguage
  context: string
  evaluatorInstructions: string
  coachIds: number[]
}

export interface PracticeSet extends PracticeSetInput {
  id: number
  createdAt: string
  updatedAt: string
}

export interface PracticeQuestion {
  id: number
  setId: number
  text: string
  position: number
  targetSeconds: number | null
  createdAt: string
  updatedAt: string
}

export interface VoiceMetrics {
  wordsPerMinute: number | null
  pauseCount: number | null
  longestPauseMs: number | null
  silencePercent: number | null
  volumeVariationDb: number | null
}

export interface CriterionScore {
  score: number
  reason: string
}

export interface PracticeFix {
  youSaid: string
  tryInstead: string
  why: string
}

export interface PracticeFeedback {
  summary: string
  criteria: Record<CriterionKey, CriterionScore>
  strengths: string[]
  fixes: PracticeFix[]
  rewrite: string
  progress: string | null
  direction: PracticeDirection | null
}

export interface PracticeAttempt {
  id: number
  questionId: number
  dictationId: number | null
  createdAt: string
  answerText: string
  durationMs: number
  voice: VoiceMetrics
  status: AttemptStatus
  score: number | null
  feedback: PracticeFeedback | null
  model: string | null
  error: string | null
  comments: PracticeComment[]
  commenting: boolean
}

export interface PracticeComment {
  id: number
  attemptId: number
  coachId: number
  coachName: string
  text: string
  createdAt: string
}

export interface PracticeArmed {
  questionId: number
  expiresAt: string
}

export interface CriterionAverage {
  key: CriterionKey
  average: number
}

export interface PracticeSetSummary {
  set: PracticeSet
  score: number | null
  practiced: number
  questionCount: number
}

export interface PracticeQuestionSummary {
  question: PracticeQuestion
  score: number | null
  attemptCount: number
}

export interface ScorePoint {
  day: string
  score: number
}

export interface PracticeSetView {
  set: PracticeSet
  score: number | null
  practiced: number
  questions: PracticeQuestionSummary[]
  criteria: CriterionAverage[]
  weakest: CriterionKey | null
  documents: PracticeDocumentRef[]
  coaches: PracticeCoachRef[]
  evolution: ScorePoint[]
}

export interface PracticeQuestionView {
  set: PracticeSet
  question: PracticeQuestion
  score: number | null
  attempts: PracticeAttempt[]
}

export interface PracticeView {
  sets: PracticeSetSummary[]
  armed: PracticeArmed | null
  notice: string | null
  hasApiKey: boolean
}

export type FrameworkKey = 'star' | 'presentPastFuture' | 'painSolutionProofNext' | 'prep'
export type AdjustmentAction = 'keep' | 'cut' | 'add' | 'replace'

export interface StructureStep {
  covered: boolean
  tip: string
}

export interface PracticeStructure {
  framework: FrameworkKey
  why: string
  steps: StructureStep[]
}

export interface PracticeAdjustment {
  action: AdjustmentAction
  text: string
  why: string
}

export interface PracticeTiming {
  targetSeconds: number
  advice: string
}

export interface PracticeDirection {
  structure: PracticeStructure | null
  missing: string[]
  adjustments: PracticeAdjustment[]
  selfQuestions: string[]
  timing: PracticeTiming | null
}

export interface PracticeDocumentInput {
  name: string
  content: string
  setIds: number[]
}

export interface PracticeDocument extends PracticeDocumentInput {
  id: number
  createdAt: string
  updatedAt: string
}

export interface PracticeDocumentRef {
  id: number
  name: string
}

export interface PracticeCoachRef {
  id: number
  name: string
}
