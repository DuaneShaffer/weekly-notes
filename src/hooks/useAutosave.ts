import { useCallback, useEffect, useRef, useState } from 'react'
import { clearDraft, writeDraft } from '../lib/drafts'

export type SaveState = 'idle' | 'pending' | 'saving' | 'saved' | 'error'

export const SAVE_FAILED_EVENT = 'weekly-notes:save-failed'
const RETRY_MS = 5000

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
 * editor unmounts or the page is hidden. `storedValue` is what the database
 * holds when the editor mounts; remount (with a key) to edit another record.
 * Until a change is saved it is also kept as a draft under `draftKey`, and a
 * failed save is retried until it succeeds or the editor unmounts.
 */
export function useAutosave(
  value: string,
  save: (value: string) => Promise<void>,
  { storedValue, draftKey, delay = 600 }: { storedValue: string; draftKey: string; delay?: number },
): SaveState {
  const [state, setState] = useState<SaveState>('idle')
  const latest = useRef(value)
  const saved = useRef(storedValue)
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
          if (latest.current !== next) return
          clearDraft(draftKey)
          if (mounted.current) setState('saved')
        },
        () => {
          saved.current = '\u0000unsaved'
          if (mounted.current) {
            setState('error')
            timer.current = setTimeout(() => void flush(), RETRY_MS)
          } else {
            window.dispatchEvent(new Event(SAVE_FAILED_EVENT))
          }
        },
      )
    const pending = chain.current
    inFlight.add(pending)
    void pending.finally(() => inFlight.delete(pending))
    return pending
  }, [draftKey])

  useEffect(() => {
    if (value === saved.current) {
      clearTimeout(timer.current)
      clearDraft(draftKey)
      setState((s) => (s === 'pending' ? 'saved' : s))
      return
    }
    writeDraft(draftKey, value)
    setState('pending')
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, delay)
  }, [value, delay, flush, draftKey])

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
