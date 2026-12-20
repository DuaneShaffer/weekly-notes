import { useEffect } from 'react'
import { useBlocker } from 'react-router-dom'

let unsavedScreens = 0

export function hasUnsavedEdits(): boolean {
  return unsavedScreens > 0
}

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
