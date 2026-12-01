import type {
  ApiKeyTestResult,
  AppSettings,
  CoachReviewDetail,
  CoachView,
  DictationRecord,
  DictionaryEntry,
  DictionaryInput,
  FocusProgress,
  InsightsPeriod,
  InsightsView,
  LocalWhisperStatus,
  OverlayState,
  PracticeAttempt,
  PracticeDocument,
  PracticeDocumentInput,
  PracticeQuestion,
  PracticeQuestionView,
  PracticeSet,
  PracticeSetInput,
  PracticeSetView,
  PracticeView,
  SettingsView,
  Snippet,
  SnippetInput,
  Transform,
  TransformInput,
  TransformsView,
  TransformTryResult,
  ReleaseStatus,
  UpdateStatus,
  WisprImportPreview,
  WisprImportResult,
  WisprImportSelection
} from './types'
import type { NoteDetail, NoteListItem, NoteSegment, NoteSpeaker, NotetakerState } from './notes'
import type { PersonalCoach, PersonalCoachInput, PersonalCoachMessage, PersonalCoachView } from './coaches'

export type Unsubscribe = () => void

export interface TranscriptorApi {
  history: {
    list(query: string): Promise<DictationRecord[]>
    retry(id: number): Promise<DictationRecord>
    remove(id: number): Promise<void>
    audio(id: number): Promise<ArrayBuffer | null>
    onChanged(callback: () => void): Unsubscribe
  }
  settings: {
    get(): Promise<SettingsView>
    update(patch: Partial<AppSettings>): Promise<SettingsView>
    setApiKey(key: string): Promise<SettingsView>
    testApiKey(): Promise<ApiKeyTestResult>
  }
  localWhisper: {
    status(): Promise<LocalWhisperStatus>
    install(): Promise<LocalWhisperStatus>
  }
  dictionary: {
    list(): Promise<DictionaryEntry[]>
    create(input: DictionaryInput): Promise<DictionaryEntry>
    update(id: number, input: DictionaryInput): Promise<DictionaryEntry>
    remove(id: number): Promise<void>
  }
  snippets: {
    list(): Promise<Snippet[]>
    create(input: SnippetInput): Promise<Snippet>
    update(id: number, input: SnippetInput): Promise<Snippet>
    remove(id: number): Promise<void>
  }
  wisprImport: {
    preview(): Promise<WisprImportPreview>
    apply(selection: WisprImportSelection): Promise<WisprImportResult>
  }
  transforms: {
    list(): Promise<TransformsView>
    create(input: TransformInput): Promise<Transform>
    update(id: number, input: TransformInput): Promise<Transform>
    remove(id: number): Promise<void>
    try(prompt: string, text: string): Promise<TransformTryResult>
  }
  insights: {
    get(period: InsightsPeriod): Promise<InsightsView | null>
  }
  coach: {
    view(): Promise<CoachView>
    review(): Promise<CoachReviewDetail>
    getReview(id: number): Promise<CoachReviewDetail>
    deleteReview(id: number): Promise<void>
    startFocus(reviewId: number, optionIndex: number, targetPercent: number | null): Promise<FocusProgress>
    updateFocusTarget(targetPercent: number | null): Promise<FocusProgress>
    onChanged(callback: () => void): Unsubscribe
  }
  practice: {
    view(): Promise<PracticeView>
    getSet(id: number): Promise<PracticeSetView>
    getQuestion(id: number): Promise<PracticeQuestionView>
    getAttempt(id: number): Promise<PracticeAttempt>
    createSet(input: PracticeSetInput): Promise<PracticeSet>
    updateSet(id: number, input: PracticeSetInput): Promise<PracticeSet>
    deleteSet(id: number): Promise<void>
    createQuestion(setId: number, text: string, targetSeconds: number | null): Promise<PracticeQuestion>
    updateQuestion(id: number, text: string, targetSeconds: number | null): Promise<PracticeQuestion>
    deleteQuestion(id: number): Promise<void>
    arm(questionId: number): Promise<void>
    cancel(): Promise<void>
    rescore(attemptId: number): Promise<void>
    deleteAttempt(id: number): Promise<void>
    listDocuments(): Promise<PracticeDocument[]>
    createDocument(input: PracticeDocumentInput): Promise<PracticeDocument>
    updateDocument(id: number, input: PracticeDocumentInput): Promise<PracticeDocument>
    deleteDocument(id: number): Promise<void>
    onChanged(callback: () => void): Unsubscribe
  }
  personalCoaches: {
    list(): Promise<PersonalCoach[]>
    view(id: number): Promise<PersonalCoachView>
    create(input: PersonalCoachInput): Promise<PersonalCoach>
    update(id: number, input: PersonalCoachInput): Promise<PersonalCoach>
    remove(id: number): Promise<void>
    send(id: number, text: string, setId: number | null): Promise<PersonalCoachMessage[]>
    startVoice(): Promise<void>
    stopVoice(): Promise<string>
    cancelVoice(): Promise<void>
  }
  overlay: {
    onState(callback: (state: OverlayState) => void): Unsubscribe
    onLevel(callback: (level: number) => void): Unsubscribe
    openSettings(): void
  }
  recorder: {
    onStart(callback: (deviceId: string) => void): Unsubscribe
    onStop(callback: () => void): Unsubscribe
    sendStarted(): void
    sendResult(wav: ArrayBuffer, durationMs: number): void
    sendLevel(level: number): void
    sendError(message: string): void
  }
  system: {
    isWisprFlowRunning(): Promise<boolean>
  }
  update: {
    status(): Promise<UpdateStatus>
    start(): Promise<UpdateStatus>
    onChanged(callback: () => void): Unsubscribe
  }
  release: {
    status(): Promise<ReleaseStatus>
    check(): Promise<ReleaseStatus>
    install(): Promise<ReleaseStatus>
    onChanged(callback: () => void): Unsubscribe
  }
  navigation: {
    onOpenSettings(callback: () => void): Unsubscribe
    onOpenNotetaker(callback: () => void): Unsubscribe
  }
  notes: {
    list(): Promise<NoteListItem[]>
    get(id: number): Promise<NoteDetail>
    rename(id: number, title: string): Promise<NoteDetail>
    remove(id: number): Promise<void>
    summarize(id: number): Promise<NoteDetail>
    onChanged(callback: () => void): Unsubscribe
  }
  notetaker: {
    start(): Promise<NotetakerState>
    state(): Promise<NotetakerState>
    pause(): Promise<NotetakerState>
    resume(): Promise<NotetakerState>
    stop(): Promise<NotetakerState>
    back(): void
    onState(callback: (state: NotetakerState) => void): Unsubscribe
    onSegment(callback: (segment: NoteSegment) => void): Unsubscribe
  }
  noteCapture: {
    onStart(callback: (deviceId: string) => void): Unsubscribe
    onPause(callback: () => void): Unsubscribe
    onResume(callback: () => void): Unsubscribe
    onStop(callback: () => void): Unsubscribe
    sendStarted(systemAudio: boolean): void
    sendChunk(speaker: NoteSpeaker, startedMs: number, wav: ArrayBuffer, durationMs: number): void
    sendStopped(): void
    sendError(message: string): void
  }
}
