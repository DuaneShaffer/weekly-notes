import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { SAVE_FAILED_EVENT } from '../hooks/useAutosave'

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
      show('A note was not saved. A copy is kept on this device and comes back when you reopen it.', 8000)
    const onUnhandled = (event: PromiseRejectionEvent) => {
      const reason = event.reason instanceof Error ? ` (${event.reason.message})` : ''
      show(`That change was not saved${reason}. Try again.`, 8000)
    }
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
