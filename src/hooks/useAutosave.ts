import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export const SAVE_FAILED_EVENT = 'weekly-notes:save-failed'

const activeFlushes = new Set<() => Promise<void>>()
const inFlight = new Set<Promise<void>>()

/** Resolves once every save already started has finished, so a read sees it. */
export async function savesSettled(): Promise<void> {
  await Promise.all([...inFlight])
}

/** Saves every editor's pending changes; used before the app reloads itself. */
export async function flushAllAutosaves(): Promise<void> {
  await Promise.all([...activeFlushes].map((flush) => flush()))
}

/**
 * Saves `value` shortly after it stops changing, and immediately when the
 * editor unmounts or the page is hidden. Mount the editor with its stored
 * value; remount it (with a key) to edit a different record.
 */
export function useAutosave(value: string, save: (value: string) => Promise<void>, delay = 600): SaveState {
  const [state, setState] = useState<SaveState>('idle')
  const latest = useRef(value)
  const saved = useRef(value)
  const saveRef = useRef(save)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const chain = useRef<Promise<void>>(Promise.resolve())
  const mounted = useRef(true)

  saveRef.current = save
  latest.current = value

  const flush = useCallback((): Promise<void> => {
    clearTimeout(timer.current)
    const next = latest.current
    if (next === saved.current) return chain.current
    saved.current = next
    if (mounted.current) setState('saving')
    chain.current = chain.current
      .then(() => saveRef.current(next))
      .then(
        () => {
          if (mounted.current && latest.current === next) setState('saved')
        },
        () => {
          saved.current = '\u0000unsaved'
          if (mounted.current) setState('error')
          else window.dispatchEvent(new Event(SAVE_FAILED_EVENT))
        },
      )
    const pending = chain.current
    inFlight.add(pending)
    void pending.finally(() => inFlight.delete(pending))
    return pending
  }, [])

  useEffect(() => {
    if (value === saved.current) {
      clearTimeout(timer.current)
      setState((s) => (s === 'pending' ? 'saved' : s))
      return
    }
    setState('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }, [value, delay, flush])

  useEffect(() => {
    mounted.current = true
    activeFlushes.add(flush)
    const onHide = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    const onPageHide = () => void flush()
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      activeFlushes.delete(flush)
      mounted.current = false
      void flush()
    }
  }, [flush])

  return state
}
