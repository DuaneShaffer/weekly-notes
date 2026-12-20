import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Answer, Project, Question, Session } from './types'

export const DB_NAME = 'weekly-notes'
const DB_VERSION = 1

export interface NotesDB extends DBSchema {
  projects: { key: string; value: Project }
  questions: { key: string; value: Question; indexes: { projectId: string } }
  sessions: { key: string; value: Session; indexes: { projectId: string } }
  answers: {
    key: string
    value: Answer
    indexes: { sessionId: string; questionId: string; sessionQuestion: [string, string] }
  }
  meta: { key: string; value: { key: string; value: unknown } }
}

export type DB = IDBPDatabase<NotesDB>

let dbPromise: Promise<DB> | null = null

export function getDB(): Promise<DB> {
  dbPromise ??= openDB<NotesDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      db.createObjectStore('projects', { keyPath: 'id' })
      db.createObjectStore('questions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
      const answers = db.createObjectStore('answers', { keyPath: 'id' })
      answers.createIndex('sessionId', 'sessionId')
      answers.createIndex('questionId', 'questionId')
      answers.createIndex('sessionQuestion', ['sessionId', 'questionId'], { unique: true })
      db.createObjectStore('meta', { keyPath: 'key' })
    },
    blocking() {
      dbPromise?.then((db) => db.close())
      dbPromise = null
    },
  })
  return dbPromise
}

export async function closeDB(): Promise<void> {
  if (!dbPromise) return
  const db = await dbPromise
  db.close()
  dbPromise = null
}
