import { useEffect, useRef, useState, type JSX } from 'react'
import { resolveLanguage, type Language } from '@shared/language'
import type { OverlayState } from '@shared/types'
import { messagesFor } from '../i18n/messages'
import { formatElapsed } from '../lib/format-elapsed'
import { createLevelMeter, normalizeLevel, stepLevelMeter } from './level-meter'

const BAR_COUNT = 12
const MIN_BAR_SCALE = 0.125

export function OverlayPill(): JSX.Element {
  const [state, setState] = useState<OverlayState>({ kind: 'hidden' })
  const [elapsed, setElapsed] = useState(formatElapsed(0))
  const [language, setLanguage] = useState<Language>('en')
  const targetLevel = useRef(0)
  const barElements = useRef<(HTMLSpanElement | null)[]>([])
  const isRecording = state.kind === 'recording'

  useEffect(() => {
    const stopState = window.transcriptor.overlay.onState(setState)
    const stopLevel = window.transcriptor.overlay.onLevel((level) => {
      targetLevel.current = normalizeLevel(level)
    })
    return () => {
      stopState()
      stopLevel()
    }
  }, [])

  const visible = state.kind !== 'hidden'
  useEffect(() => {
    if (!visible) return
    window.transcriptor.settings
      .get()
      .then(({ settings }) => setLanguage(resolveLanguage(settings.interfaceLanguage, navigator.language)))
      .catch(() => undefined)
  }, [visible])

  useEffect(() => {
    if (!isRecording) return
    const startedAt = performance.now()
    let meter = createLevelMeter(BAR_COUNT)
    let previousFrame = startedAt
    let frame = 0
    targetLevel.current = 0
    setElapsed(formatElapsed(0))
    const draw = (now: number): void => {
      meter = stepLevelMeter(meter, targetLevel.current, now - previousFrame)
      previousFrame = now
      meter.bars.forEach((level, index) => {
        const bar = barElements.current[index]
        if (bar) bar.style.transform = `scaleY(${MIN_BAR_SCALE + (1 - MIN_BAR_SCALE) * level})`
      })
      setElapsed(formatElapsed(now - startedAt))
      frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [isRecording])

  if (state.kind === 'hidden') return <div />
  const t = messagesFor(language).overlay

  return (
    <div className="flex h-screen items-center justify-center">
      <div
        data-testid="overlay-pill"
        className="flex items-center gap-2 rounded-full border border-border bg-overlay px-4 py-2 text-xs text-foreground shadow-lg"
      >
        {state.kind === 'recording' && (
          <>
            <span className="flex size-5 items-center justify-center rounded-full bg-accent/15" aria-hidden="true">
              <svg viewBox="0 0 10 10" className="size-2 text-accent motion-safe:animate-pulse">
                <rect width="10" height="10" rx="2" fill="currentColor" />
              </svg>
            </span>
            <div className="flex h-4 items-center gap-0.5" aria-label={t.recording}>
              {Array.from({ length: BAR_COUNT }, (_, index) => (
                <span
                  key={index}
                  ref={(element) => {
                    barElements.current[index] = element
                  }}
                  className="h-4 w-0.5 rounded-full bg-accent will-change-transform"
                  style={{ transform: `scaleY(${MIN_BAR_SCALE})` }}
                />
              ))}
            </div>
            <span data-testid="overlay-timer" className="font-mono text-muted tabular-nums">
              {elapsed}
            </span>
          </>
        )}
        {state.kind === 'processing' && (
          <span className="text-muted">{state.activity === 'transform' ? t.transforming : t.transcribing}</span>
        )}
        {state.kind === 'done' && <span className="text-success">{t.pasted}</span>}
        {state.kind === 'cancelled' && (
          <span data-testid="overlay-cancelled" className="text-muted">
            {t.cancelled}
          </span>
        )}
        {state.kind === 'error' && (
          <>
            <span className="text-danger">{state.message}</span>
            {state.action === 'open-settings' && (
              <button
                type="button"
                className="rounded-full bg-surface px-2 py-0.5 text-foreground hover:bg-border"
                onClick={() => window.transcriptor.overlay.openSettings()}
              >
                {t.openSettings}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
