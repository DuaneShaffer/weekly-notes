import type { IDBPTransaction } from 'idb'
import { getDB, type NotesDB } from '../db/db'
import { STORE_NAMES, type AppData } from '../db/types'
import { notifyDataChange } from '../lib/events'
import { nowIso } from '../lib/ids'
import { clearAllDrafts } from '../lib/drafts'

export const SNAPSHOT_KEY = 'restoreSnapshot'
export const LAST_EXPORT_KEY = 'lastExportAt'

export interface RestoreSnapshot {
  takenAt: string
  reason: 'replace' | 'merge'
  data: AppData
}

export async function readAllData(): Promise<AppData> {
  const tx = (await getDB()).transaction(STORE_NAMES, 'readonly')
  const [projects, questions, sessions, answers] = await Promise.all([
    tx.objectStore('projects').getAll(),
    tx.objectStore('questions').getAll(),
    tx.objectStore('sessions').getAll(),
    tx.objectStore('answers').getAll(),
  ])
  await tx.done
  return { projects, questions, sessions, answers }
}

export function isEmpty(data: AppData): boolean {
  return STORE_NAMES.every((name) => data[name].length === 0)
}

const WRITE_STORES = [...STORE_NAMES, 'meta'] as const
type WriteTx = IDBPTransaction<NotesDB, typeof WRITE_STORES, 'readwrite'>

async function openWriteTx(): Promise<WriteTx> {
  const tx = (await getDB()).transaction(WRITE_STORES, 'readwrite')
  // A failed write rejects the caller's await first; this keeps the abort from also surfacing as unhandled.
  tx.done.catch(() => {})
  return tx
}

/** Saved in the same transaction as the restore, so a failed restore leaves no stale undo. */
async function writeSnapshot(tx: WriteTx, reason: RestoreSnapshot['reason'], data: AppData): Promise<void> {
  const meta = tx.objectStore('meta')
  if (isEmpty(data)) await meta.delete(SNAPSHOT_KEY)
  else await meta.put({ key: SNAPSHOT_KEY, value: { takenAt: nowIso(), reason, data } satisfies RestoreSnapshot })
}

async function replaceStores(tx: WriteTx, data: AppData): Promise<void> {
  for (const name of STORE_NAMES) await tx.objectStore(name).clear()
  await Promise.all([
    ...data.projects.map((r) => tx.objectStore('projects').add(r)),
    ...data.questions.map((r) => tx.objectStore('questions').add(r)),
    ...data.sessions.map((r) => tx.objectStore('sessions').add(r)),
    ...data.answers.map((r) => tx.objectStore('answers').add(r)),
  ])
}

/** Replaces everything with `data`. The data it replaces is kept so the restore can be undone. */
export async function replaceAllData(data: AppData): Promise<void> {
  const current = await readAllData()
  const tx = await openWriteTx()
  await writeSnapshot(tx, 'replace', current)
  await replaceStores(tx, data)
  await tx.done
  clearAllDrafts()
  notifyDataChange()
}

export interface MergeResult {
  added: number
  updated: number
  unchanged: number
}

type Stamped = { id: string; updatedAt: string }

/**
 * Adds records the device does not have. Where both sides have the same
 * record, the more recently modified copy wins.
 */
export async function mergeData(incoming: AppData): Promise<MergeResult> {
  const current = await readAllData()
  const result: MergeResult = { added: 0, updated: 0, unchanged: 0 }
  const tx = await openWriteTx()
  await writeSnapshot(tx, 'merge', current)

  async function mergeInto<T extends Stamped>(
    store: { get(id: string): Promise<T | undefined>; put(value: T): Promise<unknown> },
    records: T[],
  ) {
    for (const record of records) {
      const current = await store.get(record.id)
      if (!current) {
        await store.put(record)
        result.added++
      } else if (record.updatedAt > current.updatedAt) {
        await store.put(record)
        result.updated++
      } else {
        result.unchanged++
      }
    }
  }

  await mergeInto(tx.objectStore('projects'), incoming.projects)

  const questions = tx.objectStore('questions')
  const nextOrder = new Map<string, number>()
  const incomingQuestions = []
  for (const question of [...incoming.questions].sort((a, b) => a.order - b.order)) {
    if (await questions.get(question.id)) {
      incomingQuestions.push(question)
      continue
    }
    if (!nextOrder.has(question.projectId)) {
      const local = await questions.index('projectId').getAll(question.projectId)
      nextOrder.set(question.projectId, local.length ? Math.max(...local.map((q) => q.order)) + 1 : 0)
    }
    const order = nextOrder.get(question.projectId)!
    nextOrder.set(question.projectId, order + 1)
    incomingQuestions.push({ ...question, order })
  }
  await mergeInto(questions, incomingQuestions)
  await mergeInto(tx.objectStore('sessions'), incoming.sessions)

  const answers = tx.objectStore('answers')
  for (const answer of incoming.answers) {
    const byId = await answers.get(answer.id)
    const byPair = await answers.index('sessionQuestion').get([answer.sessionId, answer.questionId])
    const current = byId ?? byPair
    if (!current) {
      await answers.put(answer)
      result.added++
    } else if (answer.updatedAt > current.updatedAt) {
      if (byPair && byPair.id !== answer.id) await answers.delete(byPair.id)
      await answers.put(answer)
      result.updated++
    } else {
      result.unchanged++
    }
  }

  await tx.done
  notifyDataChange()
  return result
}

export async function getSnapshot(): Promise<RestoreSnapshot | undefined> {
  const row = await (await getDB()).get('meta', SNAPSHOT_KEY)
  return row?.value as RestoreSnapshot | undefined
}

export async function undoLastRestore(): Promise<void> {
  const snapshot = await getSnapshot()
  if (!snapshot) throw new Error('There is no restore to undo.')
  const tx = await openWriteTx()
  await replaceStores(tx, snapshot.data)
  await tx.objectStore('meta').delete(SNAPSHOT_KEY)
  await tx.done
  clearAllDrafts()
  notifyDataChange()
}
