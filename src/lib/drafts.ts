const PREFIX = 'weekly-notes:draft:'

// localStorage throws when storage is full or disabled; a draft is a best-effort extra copy, so carry on without it.
function safely<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

/**
 * A synchronous copy of text not yet confirmed saved to IndexedDB. It survives
 * a reload, a killed app, or a failed save, and is restored into the editor.
 */
export function readDraft(key: string): string | null {
  return safely(() => localStorage.getItem(PREFIX + key), null)
}

export function writeDraft(key: string, value: string): void {
  safely(() => localStorage.setItem(PREFIX + key, value), undefined)
}

export function clearDraft(key: string): void {
  safely(() => localStorage.removeItem(PREFIX + key), undefined)
}

/** Drafts belong to the data they were typed against, so a restore discards them. */
export function clearAllDrafts(): void {
  safely(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  }, undefined)
}
