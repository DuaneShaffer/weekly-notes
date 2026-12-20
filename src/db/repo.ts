import { getDB, runTx } from './db'
import type { Answer, Project, Question, Session } from './types'
import { newId, nowIso } from '../lib/ids'
import { notifyDataChange } from '../lib/events'
import { todayLocal } from '../lib/dates'

async function mutate<T>(work: () => Promise<T>): Promise<T> {
  const result = await work()
  notifyDataChange()
  return result
}

// Projects

export async function listProjects(): Promise<Project[]> {
  const projects = await (await getDB()).getAll('projects')
  return projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export async function getProject(id: string): Promise<Project | undefined> {
  return (await getDB()).get('projects', id)
}

export function createProject(input: {
  name: string
  description?: string
  kind?: Project['kind']
  notesLabel?: string
}): Promise<Project> {
  return mutate(async () => {
    const now = nowIso()
    const project: Project = {
      id: newId(),
      name: input.name.trim(),
      description: input.description?.trim() ?? '',
      kind: input.kind ?? 'questions',
      notesLabel: input.notesLabel?.trim() ?? '',
      createdAt: now,
      updatedAt: now,
    }
    await runTx(['projects'], 'readwrite', (tx) => tx.objectStore('projects').add(project))
    return project
  })
}

export function updateProject(
  id: string,
  patch: Partial<Pick<Project, 'name' | 'description' | 'notesLabel'>>,
): Promise<void> {
  return mutate(() =>
    runTx(['projects'], 'readwrite', async (tx) => {
      const store = tx.objectStore('projects')
      const project = await store.get(id)
      if (!project) throw new Error('Project not found')
      await store.put({ ...project, ...patch, updatedAt: nowIso() })
    }),
  )
}

export function deleteProject(id: string): Promise<void> {
  return mutate(() =>
    runTx(['projects', 'questions', 'sessions', 'answers'], 'readwrite', async (tx) => {
      const sessionIds = await tx.objectStore('sessions').index('projectId').getAllKeys(id)
      for (const sessionId of sessionIds) {
        const answerKeys = await tx.objectStore('answers').index('sessionId').getAllKeys(sessionId)
        await Promise.all(answerKeys.map((key) => tx.objectStore('answers').delete(key)))
        await tx.objectStore('sessions').delete(sessionId)
      }
      const questionKeys = await tx.objectStore('questions').index('projectId').getAllKeys(id)
      await Promise.all(questionKeys.map((key) => tx.objectStore('questions').delete(key)))
      await tx.objectStore('projects').delete(id)
    }),
  )
}

// Questions

export async function listQuestions(projectId: string, opts: { includeArchived?: boolean } = {}): Promise<Question[]> {
  const questions = await (await getDB()).getAllFromIndex('questions', 'projectId', projectId)
  return questions.filter((q) => opts.includeArchived || !q.archived).sort((a, b) => a.order - b.order)
}

export async function getQuestion(id: string): Promise<Question | undefined> {
  return (await getDB()).get('questions', id)
}

export interface QuestionDraft {
  id?: string
  text: string
  section: string
  sourcePdf?: string
}

interface SaveQuestionsResult {
  created: number
  updated: number
  deleted: number
  archived: number
}

/**
 * Makes the project's active questions match `drafts`, in that order. Existing
 * questions keep their IDs so their answer history stays attached. A question
 * left out is deleted, or archived if any session answered it.
 */
export function saveQuestions(projectId: string, drafts: QuestionDraft[]): Promise<SaveQuestionsResult> {
  return mutate(() =>
    runTx(['questions', 'answers'], 'readwrite', async (tx) => {
      const questions = tx.objectStore('questions')
      const existing = await questions.index('projectId').getAll(projectId)
      const byId = new Map(existing.map((q) => [q.id, q]))
      const kept = new Set<string>()
      const now = nowIso()
      const result: SaveQuestionsResult = {
        created: 0,
        updated: 0,
        deleted: 0,
        archived: 0,
      }

      const usable = drafts.filter((d) => d.text.trim())
      for (const [order, draft] of usable.entries()) {
        const text = draft.text.trim()
        const section = draft.section.trim()
        const current = draft.id ? byId.get(draft.id) : undefined
        if (current) {
          kept.add(current.id)
          const changed =
            current.text !== text || current.section !== section || current.order !== order || current.archived
          if (changed) {
            await questions.put({
              ...current,
              text,
              section,
              order,
              archived: false,
              updatedAt: now,
            })
            result.updated++
          }
        } else {
          await questions.add({
            id: newId(),
            projectId,
            text,
            section,
            order,
            sourcePdf: draft.sourcePdf ?? '',
            archived: false,
            createdAt: now,
            updatedAt: now,
          })
          result.created++
        }
      }

      for (const question of existing) {
        if (kept.has(question.id) || question.archived) continue
        const answerCount = await tx.objectStore('answers').index('questionId').count(question.id)
        if (answerCount > 0) {
          await questions.put({
            ...question,
            archived: true,
            order: usable.length + question.order,
            updatedAt: now,
          })
          result.archived++
        } else {
          await questions.delete(question.id)
          result.deleted++
        }
      }
      return result
    }),
  )
}

// Sessions

export async function getSession(id: string): Promise<Session | undefined> {
  return (await getDB()).get('sessions', id)
}

function bySessionDateDesc(a: Session, b: Session): number {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
}

export async function listSessions(projectId: string): Promise<Session[]> {
  const sessions = await (await getDB()).getAllFromIndex('sessions', 'projectId', projectId)
  return sessions.sort(bySessionDateDesc)
}

export interface SessionSummary {
  session: Session
  project: Project
  answered: number
  total: number
}

export async function summarizeSessions(sessions: Session[]): Promise<SessionSummary[]> {
  const projectIds = [...new Set(sessions.map((s) => s.projectId))]
  return runTx(['projects', 'questions', 'answers'], 'readonly', async (tx) => {
    const projects = new Map(
      await Promise.all(
        projectIds.map(async (projectId) => {
          const [project, questions] = await Promise.all([
            tx.objectStore('projects').get(projectId),
            tx.objectStore('questions').index('projectId').getAll(projectId),
          ])
          return [
            projectId,
            {
              project,
              active: new Set(questions.filter((q) => !q.archived).map((q) => q.id)),
            },
          ] as const
        }),
      ),
    )
    const summaries = await Promise.all(
      sessions.map(async (session) => {
        const { project, active } = projects.get(session.projectId)!
        if (!project) return null
        const answers = await tx.objectStore('answers').index('sessionId').getAll(session.id)
        const answered = answers.filter((a) => a.notes.trim() && active.has(a.questionId)).length
        return { session, project, answered, total: active.size }
      }),
    )
    return summaries.filter((s) => s !== null)
  })
}

export async function listRecentSessions(limit: number): Promise<SessionSummary[]> {
  const sessions = await (await getDB()).getAll('sessions')
  const recent = sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, limit)
  return summarizeSessions(recent)
}

export function createSession(projectId: string, input: { date?: string; title?: string } = {}): Promise<Session> {
  return mutate(async () => {
    const now = nowIso()
    const session: Session = {
      id: newId(),
      projectId,
      date: input.date || todayLocal(),
      title: input.title?.trim() ?? '',
      notes: '',
      finishedAt: null,
      createdAt: now,
      updatedAt: now,
    }
    await runTx(['sessions'], 'readwrite', (tx) => tx.objectStore('sessions').add(session))
    return session
  })
}

export function updateSession(
  id: string,
  patch: Partial<Pick<Session, 'date' | 'title' | 'notes' | 'finishedAt'>>,
): Promise<void> {
  return mutate(() =>
    runTx(['sessions'], 'readwrite', async (tx) => {
      const store = tx.objectStore('sessions')
      const session = await store.get(id)
      if (!session) throw new Error('Session not found')
      await store.put({ ...session, ...patch, updatedAt: nowIso() })
    }),
  )
}

export function deleteSession(id: string): Promise<void> {
  return mutate(() =>
    runTx(['sessions', 'answers'], 'readwrite', async (tx) => {
      const answerKeys = await tx.objectStore('answers').index('sessionId').getAllKeys(id)
      await Promise.all(answerKeys.map((key) => tx.objectStore('answers').delete(key)))
      await tx.objectStore('sessions').delete(id)
    }),
  )
}

// Answers

export async function getSessionAnswers(sessionId: string): Promise<Map<string, Answer>> {
  const answers = await (await getDB()).getAllFromIndex('answers', 'sessionId', sessionId)
  return new Map(answers.map((a) => [a.questionId, a]))
}

export async function getAnswer(sessionId: string, questionId: string): Promise<Answer | undefined> {
  return (await getDB()).getFromIndex('answers', 'sessionQuestion', [sessionId, questionId])
}

export function saveAnswer(sessionId: string, questionId: string, notes: string): Promise<void> {
  return mutate(() =>
    runTx(['answers', 'sessions'], 'readwrite', async (tx) => {
      const answers = tx.objectStore('answers')
      const sessions = tx.objectStore('sessions')
      const session = await sessions.get(sessionId)
      if (!session) throw new Error('Session not found')
      const existing = await answers.index('sessionQuestion').get([sessionId, questionId])
      if (existing?.notes === notes || (!existing && !notes.trim())) return
      const now = nowIso()
      await answers.put(
        existing
          ? { ...existing, notes, updatedAt: now }
          : {
              id: newId(),
              projectId: session.projectId,
              sessionId,
              questionId,
              notes,
              createdAt: now,
              updatedAt: now,
            },
      )
      await sessions.put({ ...session, updatedAt: now })
    }),
  )
}

export interface HistoryEntry {
  answer: Answer
  session: Session
}

/** Answers to a question across sessions, most recent session first. */
export async function getQuestionHistory(questionId: string, opts: { beforeSessionId?: string } = {}): Promise<HistoryEntry[]> {
  const db = await getDB()
  const question = await db.get('questions', questionId)
  if (!question) return []
  const [answers, sessions] = await runTx(['answers', 'sessions'], 'readonly', (tx) =>
    Promise.all([
      tx.objectStore('answers').index('questionId').getAll(questionId),
      tx.objectStore('sessions').index('projectId').getAll(question.projectId),
    ]),
  )
  const sessionById = new Map(sessions.map((s) => [s.id, s]))
  const before = opts.beforeSessionId ? sessionById.get(opts.beforeSessionId) : undefined
  const entries: HistoryEntry[] = []
  for (const answer of answers) {
    const session = sessionById.get(answer.sessionId)
    if (!session || !answer.notes.trim()) continue
    if (before && bySessionDateDesc(session, before) <= 0) continue
    entries.push({ answer, session })
  }
  return entries.sort((x, y) => bySessionDateDesc(x.session, y.session))
}

// Meta

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await (await getDB()).get('meta', key)
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await runTx(['meta'], 'readwrite', (tx) => tx.objectStore('meta').put({ key, value }))
  notifyDataChange()
}
