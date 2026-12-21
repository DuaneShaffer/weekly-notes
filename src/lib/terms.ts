import type { Project, ProjectKind } from '../db/types'

export interface Terms {
  item: string
  items: string
  Item: string
  Items: string
  addItem: string
  /** How an item is named in navigation: people by name, questions by number. */
  label: (text: string, index: number) => string
  namePlaceholder: string
  groupLabel: string
  editorHint: string
  canImport: boolean
  numbered: boolean
  count: (n: number) => string
  progress: (done: number, total: number) => string
  notesLabel: string
  notesPlaceholder: string
  earlier: string
  all: string
  noEarlier: string
  noneYet: string
}

const QUESTIONS: Terms = {
  item: 'question',
  items: 'questions',
  Item: 'Question',
  Items: 'Questions',
  addItem: 'Add question',
  label: (_text, index) => `Question ${index + 1}`,
  namePlaceholder: 'Question',
  groupLabel: 'Section',
  editorHint:
    'Edit wording, sections and order. Removing a question that already has answers keeps those answers in its history.',
  canImport: true,
  numbered: true,
  count: (n) => `${n} question${n === 1 ? '' : 's'}`,
  progress: (done, total) => `${done} of ${total} answered`,
  notesLabel: 'This session’s notes',
  notesPlaceholder: 'What did the group say?',
  earlier: 'Earlier answers',
  all: 'All answers',
  noEarlier: 'No earlier sessions have notes for this question.',
  noneYet: 'No sessions have notes for this question yet.',
}

const PEOPLE: Terms = {
  item: 'person',
  items: 'people',
  Item: 'Person',
  Items: 'People',
  addItem: 'Add person',
  label: (text) => text,
  namePlaceholder: 'Name',
  groupLabel: 'Group',
  editorHint: 'Add, rename and reorder people. Removing someone keeps their earlier notes, and you can bring them back later.',
  canImport: false,
  numbered: false,
  count: (n) => `${n} ${n === 1 ? 'person' : 'people'}`,
  progress: (done, total) => `${done} of ${total} people`,
  notesLabel: 'Prayers & praises',
  notesPlaceholder: 'Prayer requests and praises',
  earlier: 'Earlier weeks',
  all: 'All weeks',
  noEarlier: 'Nothing recorded for this person in earlier sessions.',
  noneYet: 'Nothing recorded for this person yet.',
}

export function termsFor(project: Pick<Project, 'kind' | 'notesLabel'>): Terms {
  const base = termsForKind(project.kind)
  const label = project.notesLabel.trim()
  return label ? { ...base, notesLabel: label } : base
}

export function termsForKind(kind: ProjectKind): Terms {
  return kind === 'people' ? PEOPLE : QUESTIONS
}
