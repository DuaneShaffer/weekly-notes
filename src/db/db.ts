import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb'
import type { Answer, Project, Question, Session } from './types'
import { notifyDataChange } from '../lib/events'

export const DB_NAME = 'weekly-notes'
const DB_VERSION = 2

export interface NotesDB extends DBSchema {
  projects: { key: string; value: Project }
  questions: { key: string; value: Question; indexes: { projectId: string } }
  sessions: { key: string; value: Session; indexes: { projectId: string } }
  answers: {
    key: string
    value: Answer
    indexes: {
      sessionId: string
      questionId: string
      projectId: string
      sessionQuestion: [string, string]
    }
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
        answers.createIndex('sessionQuestion', ['sessionId', 'questionId'], {
          unique: true,
        })
        db.createObjectStore('meta', { keyPath: 'key' })
      }
      if (oldVersion < 2) tx.objectStore('answers').createIndex('projectId', 'projectId')
    },
    blocking() {
      void resetDB()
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

export function resetDB(): Promise<void> {
  const stale = dbPromise
  dbPromise = null
  return (
    stale?.then(
      (db) => db.close(),
      () => {},
    ) ?? Promise.resolve()
  )
}

// WebKit reports a dropped connection as InvalidStateError, or UnknownError ("Connection to Indexed Database server lost").
function isConnectionLost(error: unknown): boolean {
  return error instanceof DOMException && (error.name === 'InvalidStateError' || error.name === 'UnknownError')
}

export async function withReconnect<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    if (!isConnectionLost(error)) throw error
    await resetDB()
    return work()
  }
}

export function read<T>(work: (db: DB) => Promise<T>): Promise<T> {
  return withReconnect(async () => work(await getDB()))
}

/**
 * Runs `body` in one transaction and resolves once it commits; a committed
 * write tells every open screen to reload. Awaiting the body and the commit
 * together means a failed request can't also surface as an unhandled
 * rejection of the transaction.
 */
export async function runTx<Names extends ArrayLike<StoreNames<NotesDB>>, Mode extends IDBTransactionMode, T>(
  stores: Names,
  mode: Mode,
  body: (tx: IDBPTransaction<NotesDB, Names, Mode>) => Promise<T>,
): Promise<T> {
  const result = await withReconnect(async () => {
    const tx = (await getDB()).transaction(stores, mode)
    const [result] = await Promise.all([body(tx), tx.done])
    return result
  })
  if (mode === 'readwrite') notifyDataChange()
  return result
}
