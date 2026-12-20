export type ProjectKind = 'questions' | 'people'

export interface Project {
  id: string
  name: string
  description: string
  /** What the project's items are: discussion questions, or people to record notes about each session. */
  kind: ProjectKind
  /** Heading over each item's notes; empty means the default for the kind. */
  notesLabel: string
  createdAt: string
  updatedAt: string
}

export interface Question {
  id: string
  projectId: string
  text: string
  order: number
  section: string
  sourcePdf: string
  /** Removed from the project but kept because past sessions answered it. */
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Session {
  id: string
  projectId: string
  /** Local calendar date, YYYY-MM-DD. */
  date: string
  title: string
  notes: string
  finishedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface Answer {
  id: string
  projectId: string
  sessionId: string
  questionId: string
  notes: string
  createdAt: string
  updatedAt: string
}

export interface AppData {
  projects: Project[]
  questions: Question[]
  sessions: Session[]
  answers: Answer[]
}

export const STORE_NAMES = ['projects', 'questions', 'sessions', 'answers'] as const
export type StoreName = (typeof STORE_NAMES)[number]
