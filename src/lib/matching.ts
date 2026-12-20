import type { Question } from '../db/types'
import type { QuestionDraft } from '../db/repo'

export function matchKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

export interface ImportPlan {
  drafts: QuestionDraft[]
  /** Imported questions that reuse an existing question, keeping its history. */
  matched: number
  /** Imported questions skipped because the project already has them. */
  skipped: number
  added: number
}

/**
 * Decides which imported questions reuse existing ones. Replacing keeps the
 * ID of every question whose text matches, removed ones included; appending
 * skips questions the project already has and brings back removed matches.
 */
export function planImport(
  existing: Question[],
  incoming: Omit<QuestionDraft, 'id'>[],
  mode: 'append' | 'replace',
): ImportPlan {
  const byKey = new Map<string, Question>()
  for (const q of [...existing].sort((a, b) => Number(a.archived) - Number(b.archived))) {
    const key = matchKey(q.text)
    if (!byKey.has(key)) byKey.set(key, q)
  }
  const active = existing.filter((q) => !q.archived).sort((a, b) => a.order - b.order)
  const used = new Set<string>()
  const plan: ImportPlan = { drafts: [], matched: 0, skipped: 0, added: 0 }

  if (mode === 'append') {
    plan.drafts.push(...active.map((q) => ({ id: q.id, text: q.text, section: q.section })))
    active.forEach((q) => used.add(q.id))
  }
  for (const draft of incoming) {
    const match = byKey.get(matchKey(draft.text))
    if (match && used.has(match.id)) {
      plan.skipped++
    } else if (match) {
      used.add(match.id)
      plan.drafts.push({ ...draft, id: match.id })
      plan.matched++
    } else {
      plan.drafts.push(draft)
      plan.added++
    }
  }
  return plan
}
