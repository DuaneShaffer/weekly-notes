import type { IDBPTransaction } from 'idb'
import { read, runTx, type NotesDB } from '../db/db'
import { getMeta } from '../db/repo'
import { STORE_NAMES, type AppData } from '../db/types'
import { countRecords, type RecordCounts } from './format'
import { nowIso } from '../lib/ids'
import { clearAllDrafts } from '../lib/drafts'

const SNAPSHOT_KEY = 'restoreSnapshot'
const SNAPSHOT_TAKEN_KEY = 'restoreSnapshotTakenAt'

interface RestoreSnapshot {
  takenAt: string
  data: AppData
}

type AnyTx = IDBPTransaction<NotesDB, ArrayLike<(typeof STORE_NAMES)[number] | 'meta'>, IDBTransactionMode>

function readStores(tx: AnyTx): Promise<AppData> {
  return Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).getAll())).then(
    ([projects, questions, sessions, answers]) => ({ projects, questions, sessions, answers }) as AppData,
  )
}

export function readAllData(): Promise<AppData> {
  return runTx(STORE_NAMES, 'readonly', readStores)
}

export function countStoredRecords(): Promise<RecordCounts> {
  return runTx(STORE_NAMES, 'readonly', async (tx) => {
    const [projects, questions, sessions, answers] = await Promise.all(
      STORE_NAMES.map((name) => tx.objectStore(name).count()),
    )
    return { projects, questions, sessions, answers }
  })
}

export function isEmpty(counts: RecordCounts): boolean {
  return Object.values(counts).every((n) => n === 0)
}

const WRITE_STORES = [...STORE_NAMES, 'meta'] as const
type WriteTx = IDBPTransaction<NotesDB, typeof WRITE_STORES, 'readwrite'>

/** Saved in the same transaction as the restore, so a failed restore leaves no stale undo. */
async function writeSnapshot(tx: WriteTx, data: AppData): Promise<void> {
  const meta = tx.objectStore('meta')
  if (isEmpty(countRecords(data))) {
    await Promise.all([meta.delete(SNAPSHOT_KEY), meta.delete(SNAPSHOT_TAKEN_KEY)])
    return
  }
  const takenAt = nowIso()
  await Promise.all([
    meta.put({ key: SNAPSHOT_KEY, value: { takenAt, data } satisfies RestoreSnapshot }),
    meta.put({ key: SNAPSHOT_TAKEN_KEY, value: takenAt }),
  ])
}

async function replaceStores(tx: WriteTx, data: AppData): Promise<void> {
  await Promise.all(STORE_NAMES.map((name) => tx.objectStore(name).clear()))
  await Promise.all(
    STORE_NAMES.flatMap((name) =>
      (data[name] as { id: string }[]).map((record) => tx.objectStore(name).add(record as never)),
    ),
  )
}

/** Replaces everything with `data`. The data it replaces is kept so the restore can be undone. */
export async function replaceAllData(data: AppData): Promise<void> {
  await runTx(WRITE_STORES, 'readwrite', async (tx) => {
    await writeSnapshot(tx, await readStores(tx))
    await replaceStores(tx, data)
  })
  clearAllDrafts()
}

export interface MergeResult {
  added: number
  updated: number
}

type Stamped = { id: string; updatedAt: string }

/**
 * Adds records the device does not have. Where both sides have the same
 * record, the more recently modified copy wins.
 */
export function mergeData(incoming: AppData): Promise<MergeResult> {
  return runTx(WRITE_STORES, 'readwrite', async (tx) => {
    const current = await readStores(tx)
    await writeSnapshot(tx, current)
    const result: MergeResult = { added: 0, updated: 0 }
    const writes: Promise<unknown>[] = []

    function pick<T extends Stamped>(local: T[], records: T[]): T[] {
      const byId = new Map(local.map((r) => [r.id, r]))
      return records.filter((record) => {
        const existing = byId.get(record.id)
        if (existing && record.updatedAt <= existing.updatedAt) return false
        result[existing ? 'updated' : 'added']++
        return true
      })
    }

    const nextOrder = new Map<string, number>()
    for (const q of current.questions)
      nextOrder.set(q.projectId, Math.max(nextOrder.get(q.projectId) ?? 0, q.order + 1))
    const localQuestionIds = new Set(current.questions.map((q) => q.id))
    const incomingQuestions = [...incoming.questions]
      .sort((a, b) => a.order - b.order)
      .map((question) => {
        if (localQuestionIds.has(question.id)) return question
        const order = nextOrder.get(question.projectId) ?? 0
        nextOrder.set(question.projectId, order + 1)
        return { ...question, order }
      })

    for (const r of pick(current.projects, incoming.projects)) writes.push(tx.objectStore('projects').put(r))
    for (const r of pick(current.questions, incomingQuestions)) writes.push(tx.objectStore('questions').put(r))
    for (const r of pick(current.sessions, incoming.sessions)) writes.push(tx.objectStore('sessions').put(r))

    const pairKey = (a: { sessionId: string; questionId: string }) => `${a.sessionId}\u0000${a.questionId}`
    const answersById = new Map(current.answers.map((a) => [a.id, a]))
    const answersByPair = new Map(current.answers.map((a) => [pairKey(a), a]))
    for (const answer of incoming.answers) {
      const byPair = answersByPair.get(pairKey(answer))
      const existing = answersById.get(answer.id) ?? byPair
      if (existing && answer.updatedAt <= existing.updatedAt) continue
      result[existing ? 'updated' : 'added']++
      if (byPair && byPair.id !== answer.id) writes.push(tx.objectStore('answers').delete(byPair.id))
      writes.push(tx.objectStore('answers').put(answer))
    }

    await Promise.all(writes)
    return result
  })
}

export function getSnapshot(): Promise<RestoreSnapshot | undefined> {
  return getMeta<RestoreSnapshot>(SNAPSHOT_KEY)
}

export async function getSnapshotTakenAt(): Promise<string | undefined> {
  const takenAt = await getMeta<string>(SNAPSHOT_TAKEN_KEY)
  if (takenAt) return takenAt
  const hasLegacySnapshot = await read((db) => db.count('meta', SNAPSHOT_KEY))
  return hasLegacySnapshot ? (await getSnapshot())?.takenAt : undefined
}

export async function undoLastRestore(): Promise<void> {
  const snapshot = await getSnapshot()
  if (!snapshot) throw new Error('There is no restore to undo.')
  await runTx(WRITE_STORES, 'readwrite', async (tx) => {
    await replaceStores(tx, snapshot.data)
    await Promise.all([tx.objectStore('meta').delete(SNAPSHOT_KEY), tx.objectStore('meta').delete(SNAPSHOT_TAKEN_KEY)])
  })
  clearAllDrafts()
}
