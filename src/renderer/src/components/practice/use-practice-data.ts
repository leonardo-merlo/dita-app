import { useCallback, useEffect, useRef, useState } from 'react'
import { messageOf } from '@shared/text'

export interface PracticeData<T> {
  data: T | null
  error: string | null
  reload: () => Promise<void>
  run: (action: () => Promise<unknown>) => Promise<void>
}

export function usePracticeData<T>(fetch: () => Promise<T>): PracticeData<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mounted = useRef(true)
  const requestCounter = useRef(0)
  const errorFromLoad = useRef(false)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const reload = useCallback(async (): Promise<void> => {
    const request = ++requestCounter.current
    try {
      const loaded = await fetch()
      if (mounted.current && request === requestCounter.current) {
        setData(loaded)
        if (errorFromLoad.current) {
          errorFromLoad.current = false
          setError(null)
        }
      }
    } catch (loadError) {
      if (mounted.current && request === requestCounter.current) {
        errorFromLoad.current = true
        setError(messageOf(loadError))
      }
    }
  }, [fetch])

  useEffect(() => {
    void reload()
  }, [reload])

  useEffect(() => window.transcriptor.practice.onChanged(() => void reload()), [reload])

  const run = useCallback(
    async (action: () => Promise<unknown>): Promise<void> => {
      errorFromLoad.current = false
      setError(null)
      try {
        await action()
      } catch (actionError) {
        if (mounted.current) {
          errorFromLoad.current = false
          setError(messageOf(actionError))
        }
      }
      await reload()
    },
    [reload]
  )

  return { data, error, reload, run }
}
