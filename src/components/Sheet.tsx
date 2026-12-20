import { useEffect, useRef, type ReactNode } from 'react'

interface SheetProps {
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
}

/** A modal sheet that slides up from the bottom on phones. */
export function Sheet({ open, onClose, label, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const closingFromProps = useRef(false)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) {
      closingFromProps.current = true
      dialog.close()
    }
  }, [open])

  return (
    <dialog
      ref={ref}
      className="sheet-dialog"
      aria-label={label}
      onClose={() => {
        if (closingFromProps.current) closingFromProps.current = false
        else onClose()
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      {open && <div className="sheet-body">{children}</div>}
    </dialog>
  )
}

interface ConfirmSheetProps {
  open: boolean
  title: string
  message: ReactNode
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmSheet({ open, title, message, confirmLabel, danger, busy, onConfirm, onCancel }: ConfirmSheetProps) {
  return (
    <Sheet open={open} onClose={onCancel} label={title}>
      <h2>{title}</h2>
      <div className="muted">{message}</div>
      <div className="sheet-actions">
        <button type="button" className={`button block ${danger ? 'danger' : 'primary'}`} onClick={onConfirm} disabled={busy}>
          {confirmLabel}
        </button>
        <button type="button" className="button block plain" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </Sheet>
  )
}
