import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Answer, Project, Question, Session } from './types'

export const DB_NAME = 'weekly-notes'
const DB_VERSION = 2

export interface NotesDB extends DBSchema {
  projects: { key: string; value: Project }
  questions: { key: string; value: Question; indexes: { projectId: string } }
  sessions: { key: string; value: Session; indexes: { projectId: string } }
  answers: {
    key: string
    value: Answer
    indexes: { sessionId: string; questionId: string; projectId: string; sessionQuestion: [string, string] }
  }
  meta: { key: string; value: { key: string; value: unknown } }
}

export type DB = IDBPDatabase<NotesDB>

let dbPromise: Promise<DB> | null = null

export function getDB(): Promise<DB> {
  if (dbPromise) return dbPromise
  const opening = openDB<NotesDB>(DB_NAME, DB_VERSION, {
    upgrade(db, oldVersion, _newVersion, tx) {
      if (oldVersion < 1) {
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('questions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        const answers = db.createObjectStore('answers', { keyPath: 'id' })
        answers.createIndex('sessionId', 'sessionId')
        answers.createIndex('questionId', 'questionId')
        answers.createIndex('sessionQuestion', ['sessionId', 'questionId'], { unique: true })
        db.createObjectStore('meta', { keyPath: 'key' })
      }
      if (oldVersion < 2) tx.objectStore('answers').createIndex('projectId', 'projectId')
    },
    blocking() {
      resetDB()
    },
    terminated() {
      // iOS can close a backgrounded app's connection; the next call reopens it.
      dbPromise = null
    },
  })
  dbPromise = opening
  opening.catch(() => {
    if (dbPromise === opening) dbPromise = null
  })
  return opening
}

/** Drops the cached connection so the next call opens a fresh one. */
export function resetDB(): void {
  const stale = dbPromise
  dbPromise = null
  stale?.then((db) => db.close()).catch(() => {})
}

/** Runs `work`, and once more on a fresh connection if the first attempt fails. */
export async function withReconnect<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch {
    resetDB()
    return work()
  }
}

export async function closeDB(): Promise<void> {
  if (!dbPromise) return
  const db = await dbPromise
  db.close()
  dbPromise = null
}
