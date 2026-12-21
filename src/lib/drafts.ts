// localStorage writes synchronously, so a draft survives a reload, a killed app or a failed save that an IndexedDB write may not.
import { readLocal, removeLocal, removeLocalWithPrefix, writeLocal } from './storage'

const draftKey = (key: string) => `draft:${key}`

export const readDraft = (key: string) => readLocal(draftKey(key))
export const writeDraft = (key: string, value: string) => writeLocal(draftKey(key), value)
export const clearDraft = (key: string) => removeLocal(draftKey(key))

/** Drafts belong to the data they were typed against, so a restore discards them. */
export const clearAllDrafts = () => removeLocalWithPrefix('draft:')
