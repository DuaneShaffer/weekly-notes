import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { SAVE_FAILED_EVENT } from '../hooks/useAutosave'

const ToastContext = createContext<(message: string) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<{ text: string; id: number } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const show = useCallback((text: string) => {
    clearTimeout(timer.current)
    setMessage({ text, id: Date.now() })
    timer.current = setTimeout(() => setMessage(null), 2600)
  }, [])

  useEffect(() => {
    const onFailed = () => show('A note could not be saved. Check that your device has free storage.')
    window.addEventListener(SAVE_FAILED_EVENT, onFailed)
    return () => window.removeEventListener(SAVE_FAILED_EVENT, onFailed)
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
