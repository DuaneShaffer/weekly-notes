import { useId, useRef, useState } from 'react'
import { useAutosave, type SaveState } from '../hooks/useAutosave'
import { useAutoGrow } from '../hooks/useAutoGrow'
import { readDraft } from '../lib/drafts'

const SAVE_LABELS: Record<SaveState, string> = {
  idle: '',
  pending: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved yet. A copy is kept on this device and saving will retry.',
}

interface NotesEditorProps {
  label: string
  draftKey: string
  initialValue: string
  placeholder?: string
  save: (value: string) => Promise<void>
  autoFocus?: boolean
}

/** Ruled-paper notes field that saves as you type. Remount with a key to edit another record. */
export function NotesEditor({ label, draftKey, initialValue, placeholder, save, autoFocus }: NotesEditorProps) {
  const id = useId()
  const [value, setValue] = useState(() => readDraft(draftKey) ?? initialValue)
  const ref = useRef<HTMLTextAreaElement>(null)
  const state = useAutosave(value, save, { storedValue: initialValue, draftKey })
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
