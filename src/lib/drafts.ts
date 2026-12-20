const PREFIX = 'weekly-notes:draft:'

/**
 * A synchronous copy of text not yet confirmed saved to IndexedDB. It survives
 * a reload, a killed app, or a failed save, and is restored into the editor.
 */
export function readDraft(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key)
  } catch {
    return null
  }
}

export function writeDraft(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value)
  } catch {
    // Storage full or unavailable: the IndexedDB save still runs.
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key)
  } catch {
    // Nothing to clear.
  }
}

/** Drafts belong to the data they were typed against, so a restore discards them. */
export function clearAllDrafts(): void {
  try {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
  } catch {
    // Nothing to clear.
  }
}
