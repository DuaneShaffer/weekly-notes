import { readLocal, removeLocal, removeLocalWithPrefix, writeLocal } from './storage'

/**
 * A synchronous copy of text not yet confirmed saved to IndexedDB. It survives
 * a reload, a killed app, or a failed save, and is restored into the editor.
 */
const draftKey = (key: string) => `draft:${key}`

export const readDraft = (key: string) => readLocal(draftKey(key))
export const writeDraft = (key: string, value: string) => writeLocal(draftKey(key), value)
export const clearDraft = (key: string) => removeLocal(draftKey(key))

/** Drafts belong to the data they were typed against, so a restore discards them. */
export const clearAllDrafts = () => removeLocalWithPrefix('draft:')
