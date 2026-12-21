import { read, runTx, type NotesDB } from './db'
import type { Answer, Project, Question, Session } from './types'
import { newId, nowIso } from '../lib/ids'
import { todayLocal } from '../lib/dates'

export function hasNotes(answer: Answer): boolean {
  return answer.notes.trim() !== ''
}

export function answeredQuestionIds(answers: Iterable<Answer>): Set<string> {
  return new Set([...answers].filter(hasNotes).map((a) => a.questionId))
}

export function splitArchived(questions: Question[]): { active: Question[]; archived: Question[] } {
  return { active: questions.filter((q) => !q.archived), archived: questions.filter((q) => q.archived) }
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const group = groups.get(key(item))
    if (group) group.push(item)
    else groups.set(key(item), [item])
  }
  return groups
}

type PatchableStore = 'projects' | 'sessions'

async function patchRecord<S extends PatchableStore>(
  store: S,
  id: string,
  patch: Partial<NotesDB[S]['value']>,
): Promise<void> {
  await runTx([store], 'readwrite', async (tx) => {
    const records = tx.objectStore(store)
    const record = await records.get(id)
    if (!record) throw new Error(`${store === 'projects' ? 'Project' : 'Session'} not found`)
    await records.put({ ...record, ...patch, updatedAt: nowIso() })
  })
}

export function getProject(id: string): Promise<Project | undefined> {
  return read((db) => db.get('projects', id))
}

export async function createProject(input: {
  name: string
  description?: string
  kind?: Project['kind']
  notesLabel?: string
}): Promise<Project> {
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
}

export function updateProject(id: string, patch: Partial<Pick<Project, 'name' | 'description' | 'notesLabel'>>) {
  return patchRecord('projects', id, patch)
}

export async function deleteProject(id: string): Promise<void> {
  await runTx(['projects', 'questions', 'sessions', 'answers'], 'readwrite', async (tx) => {
    await Promise.all(
      (['answers', 'sessions', 'questions'] as const).map(async (name) => {
        const store = tx.objectStore(name)
        const keys = await store.index('projectId').getAllKeys(id)
        await Promise.all(keys.map((key) => store.delete(key)))
      }),
    )
    await tx.objectStore('projects').delete(id)
  })
}

export async function listQuestions(projectId: string, opts: { includeArchived?: boolean } = {}): Promise<Question[]> {
  const questions = await read((db) => db.getAllFromIndex('questions', 'projectId', projectId))
  return questions.filter((q) => opts.includeArchived || !q.archived).sort((a, b) => a.order - b.order)
}

export function getQuestion(id: string): Promise<Question | undefined> {
  return read((db) => db.get('questions', id))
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
 * left out is deleted, or archived if any session has notes for it.
 */
export function saveQuestions(projectId: string, drafts: QuestionDraft[]): Promise<SaveQuestionsResult> {
  return runTx(['questions', 'answers'], 'readwrite', async (tx) => {
    const questions = tx.objectStore('questions')
    const existing = await questions.index('projectId').getAll(projectId)
    const byId = new Map(existing.map((q) => [q.id, q]))
    const kept = new Set<string>()
    const now = nowIso()
    const result: SaveQuestionsResult = { created: 0, updated: 0, deleted: 0, archived: 0 }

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
          await questions.put({ ...current, text, section, order, archived: false, updatedAt: now })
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
      const answers = await tx.objectStore('answers').index('questionId').getAll(question.id)
      if (answers.some(hasNotes)) {
        await questions.put({ ...question, archived: true, order: usable.length + question.order, updatedAt: now })
        result.archived++
      } else {
        await Promise.all(answers.map((a) => tx.objectStore('answers').delete(a.id)))
        await questions.delete(question.id)
        result.deleted++
      }
    }
    return result
  })
}

export function getSession(id: string): Promise<Session | undefined> {
  return read((db) => db.get('sessions', id))
}

export function bySessionDateDesc(a: Session, b: Session): number {
  return b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)
}

export async function listSessions(projectId: string): Promise<Session[]> {
  const sessions = await read((db) => db.getAllFromIndex('sessions', 'projectId', projectId))
  return sessions.sort(bySessionDateDesc)
}

export interface SessionSummary {
  session: Session
  project: Project
  answered: number
  total: number
}

// Past this many sessions from one project, one read of the project's answers beats one read per session.
const PER_SESSION_READ_LIMIT = 12

export function summarizeSessions(sessions: Session[]): Promise<SessionSummary[]> {
  const byProject = groupBy(sessions, (s) => s.projectId)
  return runTx(['projects', 'questions', 'answers'], 'readonly', async (tx) => {
    const answers = tx.objectStore('answers')
    const groups = await Promise.all(
      [...byProject].map(async ([projectId, projectSessions]) => {
        const [project, questions] = await Promise.all([
          tx.objectStore('projects').get(projectId),
          tx.objectStore('questions').index('projectId').getAll(projectId),
        ])
        if (!project) return []
        const active = new Set(splitArchived(questions).active.map((q) => q.id))
        const sessionAnswers =
          projectSessions.length > PER_SESSION_READ_LIMIT
            ? groupBy(await answers.index('projectId').getAll(projectId), (a) => a.sessionId)
            : new Map(
                await Promise.all(
                  projectSessions.map(async (s) => [s.id, await answers.index('sessionId').getAll(s.id)] as const),
                ),
              )
        return projectSessions.map((session) => {
          const answered = (sessionAnswers.get(session.id) ?? []).filter(
            (a) => hasNotes(a) && active.has(a.questionId),
          ).length
          return { session, project, answered, total: active.size }
        })
      }),
    )
    const summaries = new Map(groups.flat().map((s) => [s.session.id, s]))
    return sessions.flatMap((s) => summaries.get(s.id) ?? [])
  })
}

export async function createSession(
  projectId: string,
  input: { date?: string; title?: string } = {},
): Promise<Session> {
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
}

export function updateSession(id: string, patch: Partial<Pick<Session, 'date' | 'title' | 'notes' | 'finishedAt'>>) {
  return patchRecord('sessions', id, patch)
}

export async function deleteSession(id: string): Promise<void> {
  await runTx(['sessions', 'answers'], 'readwrite', async (tx) => {
    const answers = tx.objectStore('answers')
    const keys = await answers.index('sessionId').getAllKeys(id)
    await Promise.all([...keys.map((key) => answers.delete(key)), tx.objectStore('sessions').delete(id)])
  })
}

export async function getSessionAnswers(sessionId: string): Promise<Map<string, Answer>> {
  const answers = await read((db) => db.getAllFromIndex('answers', 'sessionId', sessionId))
  return new Map(answers.map((a) => [a.questionId, a]))
}

export function getAnswer(sessionId: string, questionId: string): Promise<Answer | undefined> {
  return read((db) => db.getFromIndex('answers', 'sessionQuestion', [sessionId, questionId]))
}

export async function saveAnswer(sessionId: string, questionId: string, notes: string): Promise<void> {
  await runTx(['answers', 'sessions'], 'readwrite', async (tx) => {
    const answers = tx.objectStore('answers')
    const sessions = tx.objectStore('sessions')
    const [session, existing] = await Promise.all([
      sessions.get(sessionId),
      answers.index('sessionQuestion').get([sessionId, questionId]),
    ])
    if (!session) throw new Error('Session not found')
    if (existing?.notes === notes) return
    const now = nowIso()
    if (!notes.trim()) {
      if (!existing) return
      await answers.delete(existing.id)
    } else {
      await answers.put(
        existing
          ? { ...existing, notes, updatedAt: now }
          : { id: newId(), projectId: session.projectId, sessionId, questionId, notes, createdAt: now, updatedAt: now },
      )
    }
    await sessions.put({ ...session, updatedAt: now })
  })
}

export interface HistoryEntry {
  answer: Answer
  session: Session
}

/** Answers to a question across sessions, most recent session first. */
export function getQuestionHistory(
  questionId: string,
  opts: { beforeSessionId?: string } = {},
): Promise<HistoryEntry[]> {
  return runTx(['questions', 'answers', 'sessions'], 'readonly', async (tx) => {
    const question = await tx.objectStore('questions').get(questionId)
    if (!question) return []
    const [answers, sessions] = await Promise.all([
      tx.objectStore('answers').index('questionId').getAll(questionId),
      tx.objectStore('sessions').index('projectId').getAll(question.projectId),
    ])
    const sessionById = new Map(sessions.map((s) => [s.id, s]))
    const before = opts.beforeSessionId ? sessionById.get(opts.beforeSessionId) : undefined
    const entries: HistoryEntry[] = []
    for (const answer of answers) {
      const session = sessionById.get(answer.sessionId)
      if (!session || !hasNotes(answer)) continue
      if (before && bySessionDateDesc(session, before) <= 0) continue
      entries.push({ answer, session })
    }
    return entries.sort((x, y) => bySessionDateDesc(x.session, y.session))
  })
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  const row = await read((db) => db.get('meta', key))
  return row?.value as T | undefined
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await runTx(['meta'], 'readwrite', (tx) => tx.objectStore('meta').put({ key, value }))
}

export interface ProjectOverview {
  project: Project
  itemCount: number
  lastSession: Session | undefined
}

export async function getOverview(
  recentLimit: number,
): Promise<{ projects: ProjectOverview[]; recent: SessionSummary[] }> {
  const [projects, questions, sessions] = await runTx(['projects', 'questions', 'sessions'], 'readonly', (tx) =>
    Promise.all([
      tx.objectStore('projects').getAll(),
      tx.objectStore('questions').getAll(),
      tx.objectStore('sessions').getAll(),
    ]),
  )
  const activeByProject = groupBy(splitArchived(questions).active, (q) => q.projectId)
  const sessionsByProject = groupBy(sessions, (s) => s.projectId)
  const overviews = projects
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    .map((project) => ({
      project,
      itemCount: activeByProject.get(project.id)?.length ?? 0,
      lastSession: sessionsByProject.get(project.id)?.sort(bySessionDateDesc)[0],
    }))
  const recent = sessions.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, recentLimit)
  return { projects: overviews, recent: await summarizeSessions(recent) }
}
