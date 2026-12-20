import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { SAVE_FAILED_EVENT } from '../hooks/useAutosave'
import { errorText } from '../lib/errors'

export const LONG_TOAST_MS = 8000

const ToastContext = createContext<(message: string, duration?: number) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const show = useCallback((text: string, duration = 2600) => {
    clearTimeout(timer.current)
    setMessage({ text, id: Date.now() })
    timer.current = setTimeout(() => setMessage(null), duration)
  }, [])

  useEffect(() => {
    const onFailed = () =>
      show('A note was not saved. A copy is kept on this device and comes back when you reopen it.', LONG_TOAST_MS)
    const onUnhandled = (event: PromiseRejectionEvent) => show(errorText(event.reason, 'Something went wrong'), LONG_TOAST_MS)
    window.addEventListener(SAVE_FAILED_EVENT, onFailed)
    window.addEventListener('unhandledrejection', onUnhandled)
    return () => {
      window.removeEventListener(SAVE_FAILED_EVENT, onFailed)
      window.removeEventListener('unhandledrejection', onUnhandled)
    }
  }, [show])

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {message && (
          <div key={message.id} className="toast">
            {message.text}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  return useContext(ToastContext)
}
