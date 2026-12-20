import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

let unsavedScreens = 0

/** True while some screen holds edits that only save when the person taps Save. */
export function hasUnsavedEdits(): boolean {
  return unsavedScreens > 0
}

/** Asks before leaving a screen with unsaved edits, in the app or by closing the tab. */
export function useUnsavedGuard(dirty: boolean) {
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname)

  useEffect(() => {
    if (!dirty) return
    unsavedScreens++
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => {
      unsavedScreens--
      window.removeEventListener('beforeunload', onBeforeUnload)
    }
  }, [dirty])

  return blocker
}
