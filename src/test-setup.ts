import 'fake-indexeddb/auto'
;(globalThis as Record<string, unknown>).__APP_VERSION__ = 'test'
import { beforeEach } from 'vitest'
import { DB_NAME, resetDB } from './db/db'

export async function wipeDatabase(): Promise<void> {
  await resetDB()
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}

beforeEach(wipeDatabase)
