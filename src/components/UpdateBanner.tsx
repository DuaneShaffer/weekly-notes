import { useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { flushAllAutosaves } from '../hooks/useAutosave'
import { hasUnsavedEdits } from '../hooks/useUnsavedGuard'

const HOURLY = 60 * 60 * 1000

export function UpdateBanner() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (registration) setInterval(() => void registration.update(), HOURLY)
    },
  })

  const [dismissed, setDismissed] = useState(false)

  if (!needRefresh || dismissed) return null
  return (
    <div className="update-banner" role="status">
      <p>A new version is ready.</p>
      <button type="button" className="button plain" onClick={() => setDismissed(true)}>
        Later
      </button>
      <button
        type="button"
        className="button primary"
        onClick={async () => {
          if (hasUnsavedEdits() && !window.confirm('Updating reloads the app and discards the changes on this screen. Update anyway?')) {
            return
          }
          await flushAllAutosaves()
          await updateServiceWorker(true)
        }}
      >
        Update
      </button>
    </div>
  )
}
