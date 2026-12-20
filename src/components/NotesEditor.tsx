import { useId, useRef, useState } from 'react'
import { useAutosave, type SaveState } from '../hooks/useAutosave'
import { useAutoGrow } from '../hooks/useAutoGrow'

const SAVE_LABELS: Record<SaveState, string> = {
  idle: '',
  pending: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved. Check storage space, then keep typing to retry.',
}

interface NotesEditorProps {
  label: string
  initialValue: string
  placeholder?: string
  save: (value: string) => Promise<void>
  autoFocus?: boolean
}

/** Ruled-paper notes field that saves as you type. Remount with a key to edit another record. */
export function NotesEditor({ label, initialValue, placeholder, save, autoFocus }: NotesEditorProps) {
  const id = useId()
  const [value, setValue] = useState(initialValue)
  const ref = useRef<HTMLTextAreaElement>(null)
  const state = useAutosave(value, save)
  useAutoGrow(ref, value)

  return (
    <div>
      <div className="notes-head">
        <label htmlFor={id}>{label}</label>
        <span className={`save-state ${state === 'error' ? 'error' : ''}`} aria-live="polite">
          {SAVE_LABELS[state]}
        </span>
      </div>
      <div className="notes-page" onClick={() => ref.current?.focus()}>
        <textarea
          id={id}
          ref={ref}
          className="notes-input"
          value={value}
          placeholder={placeholder}
          onChange={(event) => setValue(event.target.value)}
          autoFocus={autoFocus}
          autoCapitalize="sentences"
          spellCheck
        />
      </div>
    </div>
  )
}
