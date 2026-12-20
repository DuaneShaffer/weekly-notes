import type { Answer, AppData, Project, Question, Session } from '../db/types'

export const BACKUP_APP_ID = 'weekly-notes'
export const BACKUP_FORMAT_VERSION = 1

export interface BackupFile {
  app: typeof BACKUP_APP_ID
  formatVersion: number
  exportedAt: string
  appVersion: string
  data: AppData
}

export function makeBackup(data: AppData, appVersion: string): BackupFile {
  return {
    app: BACKUP_APP_ID,
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    data,
  }
}

export function backupFileName(exportedAt: string): string {
  return `weekly-notes-backup-${exportedAt.slice(0, 19).replace(/[:T]/g, '-')}.json`
}

export type ValidationResult = { ok: true; backup: BackupFile } | { ok: false; errors: string[] }

type FieldKind = 'string' | 'number' | 'boolean' | 'date' | 'timestamp' | 'timestamp|null' | 'projectKind'
type Shape = Record<string, FieldKind>

const PROJECT: Shape = {
  id: 'string',
  name: 'string',
  description: 'string',
  kind: 'projectKind',
  notesLabel: 'string',
  createdAt: 'timestamp',
  updatedAt: 'timestamp',
}
const QUESTION: Shape = {
  id: 'string',
  projectId: 'string',
  text: 'string',
  order: 'number',
  section: 'string',
  sourcePdf: 'string',
  archived: 'boolean',
  createdAt: 'timestamp',
  updatedAt: 'timestamp',
}
const SESSION: Shape = {
  id: 'string',
  projectId: 'string',
  date: 'date',
  title: 'string',
  notes: 'string',
  finishedAt: 'timestamp|null',
  createdAt: 'timestamp',
  updatedAt: 'timestamp',
}
const ANSWER: Shape = {
  id: 'string',
  projectId: 'string',
  sessionId: 'string',
  questionId: 'string',
  notes: 'string',
  createdAt: 'timestamp',
  updatedAt: 'timestamp',
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
/** Exactly what Date.toISOString() writes, so timestamps compare correctly as strings during a merge. */
const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

function fieldOk(value: unknown, kind: FieldKind): boolean {
  switch (kind) {
    case 'string':
      return typeof value === 'string'
    case 'number':
      return typeof value === 'number' && Number.isFinite(value)
    case 'boolean':
      return typeof value === 'boolean'
    case 'date':
      return typeof value === 'string' && DATE_RE.test(value)
    case 'timestamp':
      return typeof value === 'string' && ISO_TIMESTAMP_RE.test(value) && !Number.isNaN(Date.parse(value))
    case 'timestamp|null':
      return value === null || fieldOk(value, 'timestamp')
    case 'projectKind':
      return value === 'questions' || value === 'people'
  }
}

function checkRecords<T>(label: string, value: unknown, shape: Shape, errors: string[]): T[] {
  if (!Array.isArray(value)) {
    errors.push(`"${label}" is missing or is not a list.`)
    return []
  }
  const seen = new Set<string>()
  value.forEach((record, i) => {
    if (typeof record !== 'object' || record === null) {
      errors.push(`${label}[${i}] is not an object.`)
      return
    }
    const r = record as Record<string, unknown>
    for (const [field, kind] of Object.entries(shape)) {
      if (!fieldOk(r[field], kind)) errors.push(`${label}[${i}].${field} is missing or invalid.`)
    }
    if (typeof r.id === 'string') {
      if (!r.id) errors.push(`${label}[${i}] has an empty id.`)
      if (seen.has(r.id)) errors.push(`${label} has a duplicate id "${r.id}".`)
      seen.add(r.id)
    }
  })
  return value as T[]
}

const MAX_ERRORS = 20

/** Fields added after the first backups were written get their defaults. */
function withProjectDefaults(value: unknown): unknown {
  if (!Array.isArray(value)) return value
  return value.map((record) =>
    typeof record === 'object' && record !== null ? { kind: 'questions', notesLabel: '', ...record } : record,
  )
}

export function validateBackup(input: unknown): ValidationResult {
  if (typeof input !== 'object' || input === null) {
    return { ok: false, errors: ['The file is not a Weekly Notes backup.'] }
  }
  const file = input as Record<string, unknown>
  if (file.app !== BACKUP_APP_ID) return { ok: false, errors: ['The file is not a Weekly Notes backup.'] }
  if (typeof file.formatVersion !== 'number' || !Number.isInteger(file.formatVersion) || file.formatVersion < 1) {
    return { ok: false, errors: ['The backup has no valid format version.'] }
  }
  if (file.formatVersion > BACKUP_FORMAT_VERSION) {
    return {
      ok: false,
      errors: [`This backup was made by a newer version of the app (format ${file.formatVersion}). Update the app, then try again.`],
    }
  }
  if (typeof file.data !== 'object' || file.data === null) return { ok: false, errors: ['The backup has no data.'] }

  const errors: string[] = []
  const raw = file.data as Record<string, unknown>
  const projects = checkRecords<Project>('projects', withProjectDefaults(raw.projects), PROJECT, errors)
  const questions = checkRecords<Question>('questions', raw.questions, QUESTION, errors)
  const sessions = checkRecords<Session>('sessions', raw.sessions, SESSION, errors)
  const answers = checkRecords<Answer>('answers', raw.answers, ANSWER, errors)

  if (errors.length === 0) {
    const projectIds = new Set(projects.map((p) => p.id))
    const questionById = new Map(questions.map((q) => [q.id, q]))
    const sessionById = new Map(sessions.map((s) => [s.id, s]))
    for (const q of questions) {
      if (!projectIds.has(q.projectId)) errors.push(`Question "${q.id}" belongs to a project that is not in the backup.`)
    }
    for (const s of sessions) {
      if (!projectIds.has(s.projectId)) errors.push(`Session "${s.id}" belongs to a project that is not in the backup.`)
    }
    const pairs = new Set<string>()
    for (const a of answers) {
      const session = sessionById.get(a.sessionId)
      const question = questionById.get(a.questionId)
      if (!session) errors.push(`Answer "${a.id}" refers to a session that is not in the backup.`)
      if (!question) errors.push(`Answer "${a.id}" refers to a question that is not in the backup.`)
      if (session && question && session.projectId !== question.projectId) {
        errors.push(`Answer "${a.id}" links a session and a question from different projects.`)
      }
      if (session && a.projectId !== session.projectId) errors.push(`Answer "${a.id}" has the wrong project.`)
      const pair = `${a.sessionId}\u0000${a.questionId}`
      if (pairs.has(pair)) errors.push(`Answer "${a.id}" duplicates another answer for the same session and question.`)
      pairs.add(pair)
    }
  }

  if (errors.length > 0) {
    const shown = errors.slice(0, MAX_ERRORS)
    if (errors.length > MAX_ERRORS) shown.push(`…and ${errors.length - MAX_ERRORS} more problems.`)
    return { ok: false, errors: shown }
  }

  return {
    ok: true,
    backup: {
      app: BACKUP_APP_ID,
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: typeof file.exportedAt === 'string' ? file.exportedAt : '',
      appVersion: typeof file.appVersion === 'string' ? file.appVersion : '',
      data: { projects, questions, sessions, answers },
    },
  }
}

export function parseBackupText(text: string): ValidationResult {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, errors: ['The file is not valid JSON.'] }
  }
  return validateBackup(json)
}

export function countRecords(data: AppData) {
  return {
    projects: data.projects.length,
    questions: data.questions.length,
    sessions: data.sessions.length,
    answers: data.answers.filter((a) => a.notes.trim()).length,
  }
}
