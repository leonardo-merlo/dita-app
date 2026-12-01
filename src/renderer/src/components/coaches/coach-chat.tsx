import { useCallback, useEffect, useRef, useState, type FormEvent, type JSX } from 'react'
import { MAX_COACH_MESSAGE, type PersonalCoachMessage, type PersonalCoachView } from '@shared/coaches'
import { messageOf } from '@shared/text'
import { ErrorBanner } from '@renderer/components/layout/error-banner'
import { NavIcons } from '@renderer/components/layout/icons'
import { Button } from '@renderer/components/ui/button'
import { Card } from '@renderer/components/ui/card'
import { NativeSelect } from '@renderer/components/ui/native-select'
import { Textarea } from '@renderer/components/ui/textarea'
import { useT } from '@renderer/i18n/preferences'
import { cn } from '@renderer/lib/cn'

type VoiceState = 'idle' | 'starting' | 'recording' | 'transcribing'

interface CoachChatProps {
  coachId: number
  onBack: () => void
}

function MessageBubble({ role, text, pending = false }: { role: PersonalCoachMessage['role']; text: string; pending?: boolean }): JSX.Element {
  return (
    <div className={cn('flex', role === 'user' ? 'justify-end' : 'justify-start')}>
      <p
        data-testid="coach-message"
        data-role={role}
        className={cn(
          'max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm',
          role === 'user' ? 'bg-accent text-on-accent' : 'border border-border bg-surface-raised text-foreground',
          pending && 'opacity-60'
        )}
      >
        {text}
      </p>
    </div>
  )
}

export function CoachChat({ coachId, onBack }: CoachChatProps): JSX.Element {
  const t = useT()
  const [view, setView] = useState<PersonalCoachView | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [text, setText] = useState('')
  const [setId, setSetId] = useState('')
  const [pending, setPending] = useState<string | null>(null)
  const [voice, setVoice] = useState<VoiceState>('idle')
  const voiceRef = useRef<VoiceState>('idle')
  const endRef = useRef<HTMLDivElement>(null)

  const changeVoice = (next: VoiceState): void => {
    voiceRef.current = next
    setVoice(next)
  }

  const load = useCallback(async (): Promise<void> => {
    try {
      setView(await window.transcriptor.personalCoaches.view(coachId))
      setLoadError(null)
    } catch (viewError) {
      setLoadError(t.coaches.couldNotLoad(messageOf(viewError)))
    }
  }, [coachId, t])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(
    () => () => {
      if (voiceRef.current === 'recording' || voiceRef.current === 'starting') void window.transcriptor.personalCoaches.cancelVoice().catch(() => undefined)
    },
    []
  )

  const messageCount = view?.messages.length ?? 0
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messageCount, pending])

  const send = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    const message = text.trim()
    if (message === '' || pending !== null) return
    setError(null)
    setPending(message)
    try {
      const saved = await window.transcriptor.personalCoaches.send(coachId, message, setId === '' ? null : Number(setId))
      setView((current) => (current === null ? current : { ...current, messages: [...current.messages, ...saved] }))
      setText('')
    } catch (sendError) {
      setError(messageOf(sendError))
    } finally {
      setPending(null)
    }
  }

  const toggleVoice = async (): Promise<void> => {
    setError(null)
    if (voiceRef.current === 'idle') {
      changeVoice('starting')
      try {
        await window.transcriptor.personalCoaches.startVoice()
        changeVoice('recording')
      } catch (startError) {
        changeVoice('idle')
        setError(messageOf(startError))
      }
      return
    }
    if (voiceRef.current !== 'recording') return
    changeVoice('transcribing')
    try {
      const transcript = await window.transcriptor.personalCoaches.stopVoice()
      setText((current) => (current.trim() === '' ? transcript : `${current.trimEnd()} ${transcript}`).slice(0, MAX_COACH_MESSAGE))
    } catch (stopError) {
      setError(messageOf(stopError))
    } finally {
      changeVoice('idle')
    }
  }

  if (view === null) {
    return (
      <>
        <div>
          <Button variant="ghost" data-testid="coach-back" onClick={onBack}>
            ← {t.coaches.back}
          </Button>
        </div>
        {loadError ? <ErrorBanner message={loadError} /> : <p className="text-sm text-muted">{t.common.loading}</p>}
      </>
    )
  }

  const recording = voice === 'recording'
  const contextOptions = [{ value: '', label: t.coaches.noContext }, ...view.practiceSets.map((set) => ({ value: String(set.id), label: set.name }))]

  return (
    <>
      <div>
        <Button variant="ghost" data-testid="coach-back" onClick={onBack}>
          ← {t.coaches.back}
        </Button>
      </div>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 data-testid="coach-chat-title" className="text-[26px] font-semibold leading-tight tracking-tight">
            {view.coach.name}
          </h1>
          {view.coach.focus !== '' && <p className="text-sm text-muted">{view.coach.focus}</p>}
        </div>
        <span
          data-testid="coach-voice-soon"
          aria-disabled="true"
          className="cursor-not-allowed rounded-md border border-border px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-muted/70"
        >
          {t.coaches.voiceSoon}
        </span>
      </header>
      <div className="flex flex-col gap-1 text-xs text-muted">
        <p>{t.coaches.privacyNote}</p>
        {!view.hasApiKey && <p data-testid="coach-needs-key">{t.coaches.needsKey}</p>}
      </div>
      <Card className="flex flex-col gap-3 p-4">
        {view.messages.length === 0 && pending === null ? (
          <p data-testid="coach-chat-empty" className="py-6 text-center text-sm text-muted">
            {t.coaches.conversationEmpty}
          </p>
        ) : (
          <div data-testid="coach-messages" className="flex max-h-[55vh] flex-col gap-2.5 overflow-y-auto pr-1">
            {view.messages.map((message) => (
              <MessageBubble key={message.id} role={message.role} text={message.text} />
            ))}
            {pending !== null && <MessageBubble role="user" text={pending} pending />}
            {pending !== null && (
              <p data-testid="coach-thinking" className="text-sm text-muted">
                {t.coaches.thinking}
              </p>
            )}
            <div ref={endRef} />
          </div>
        )}
      </Card>
      {error && (
        <div data-testid="coach-error">
          <ErrorBanner message={error} />
        </div>
      )}
      <form onSubmit={(event) => void send(event)} className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4">
        <Textarea
          data-testid="coach-input"
          aria-label={t.coaches.message}
          placeholder={t.coaches.messagePlaceholder}
          value={text}
          maxLength={MAX_COACH_MESSAGE}
          disabled={pending !== null}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{t.coaches.context}</span>
          <NativeSelect label={t.coaches.context} testId="coach-context-select" value={setId} options={contextOptions} onValueChange={setSetId} />
          <div className="ml-auto flex items-center gap-2">
            {recording && (
              <span data-testid="coach-recording" role="status" className="flex items-center gap-1.5 text-xs text-danger">
                <span className="size-2 animate-pulse rounded-full bg-danger" />
                {t.coaches.recording}
              </span>
            )}
            {voice === 'transcribing' && (
              <span data-testid="coach-transcribing" role="status" className="text-xs text-muted">
                {t.coaches.transcribing}
              </span>
            )}
            <Button
              data-testid="coach-mic"
              variant={recording ? 'primary' : 'secondary'}
              aria-label={recording ? t.coaches.stopRecording : t.coaches.record}
              aria-pressed={recording}
              title={recording ? t.coaches.stopRecording : t.coaches.record}
              disabled={pending !== null || voice === 'starting' || voice === 'transcribing'}
              onClick={() => void toggleVoice()}
            >
              {NavIcons.dictation}
            </Button>
            <Button type="submit" variant="primary" data-testid="coach-send" disabled={pending !== null || text.trim() === '' || voice !== 'idle'}>
              {t.coaches.send}
            </Button>
          </div>
        </div>
      </form>
    </>
  )
}
