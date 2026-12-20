import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useAutosave, type SaveState } from '../hooks/useAutosave'
import { useAutoGrow } from '../hooks/useAutoGrow'
import { clearDraft, readDraft, writeDraft } from '../lib/drafts'

const SAVE_LABELS: Record<SaveState, string> = {
  idle: '',
  pending: 'Editing…',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Not saved yet. A copy is kept on this device and saving will retry.',
}

interface NotesEditorProps {
  label: string
  /** Identifies the record being edited, for the on-device draft copy. */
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

  const persist = useCallback(
    async (next: string) => {
      await save(next)
      if (readDraft(draftKey) === next) clearDraft(draftKey)
    },
    [save, draftKey],
  )
  const state = useAutosave(value, persist, initialValue)
  const unchanged = state === 'saved' || (state === 'idle' && value === initialValue)
  useEffect(() => {
    if (unchanged && readDraft(draftKey) === value) clearDraft(draftKey)
  }, [unchanged, value, draftKey])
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
          onChange={(event) => {
            writeDraft(draftKey, event.target.value)
            setValue(event.target.value)
          }}
          autoFocus={autoFocus}
          autoCapitalize="sentences"
          spellCheck
        />
      </div>
    </div>
  )
}
