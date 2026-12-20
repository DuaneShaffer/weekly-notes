import { useRegisterSW } from 'virtual:pwa-register/react'
import { flushAllAutosaves } from '../hooks/useAutosave'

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

  if (!needRefresh) return null
  return (
    <div className="update-banner" role="status">
      <p>A new version is ready.</p>
      <button
        type="button"
        className="button primary"
        onClick={async () => {
          await flushAllAutosaves()
          await updateServiceWorker(true)
        }}
      >
        Update
      </button>
    </div>
  )
}
