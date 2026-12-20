import type { Blocker } from 'react-router-dom'
import { ConfirmSheet } from './Sheet'

export function LeaveSheet({ blocker, what }: { blocker: Blocker; what: string }) {
  return (
    <ConfirmSheet
      open={blocker.state === 'blocked'}
      title="Discard changes?"
      message={<p>You have unsaved {what}. Leaving now discards them.</p>}
      confirmLabel="Discard changes"
      danger
      onConfirm={() => blocker.proceed?.()}
      onCancel={() => blocker.reset?.()}
    />
  )
}
