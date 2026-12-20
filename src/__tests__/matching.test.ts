import { describe, expect, it } from 'vitest'
import { planImport } from '../lib/matching'
import type { Question } from '../db/types'

const q = (id: string, text: string, order: number, archived = false): Question => ({
  id,
  projectId: 'p',
  text,
  order,
  section: '',
  sourcePdf: '',
  archived,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

const draft = (text: string) => ({ text, section: '', sourcePdf: 'new.pdf' })

describe('planImport', () => {
  const existing = [q('a', 'What went well?', 0), q('b', 'What was hard?', 1), q('old', 'Who helped you?', 2, true)]

  it('reuses IDs when replacing so history stays attached', () => {
    const plan = planImport(existing, [draft('What went WELL'), draft('Who helped you?'), draft('Brand new?')], 'replace')
    expect(plan.drafts.map((d) => d.id)).toEqual(['a', 'old', undefined])
    expect(plan).toMatchObject({ matched: 2, added: 1, skipped: 0 })
  })

  it('skips questions the project already has when appending', () => {
    const plan = planImport(existing, [draft('What was hard?'), draft('Who helped you?'), draft('Brand new?')], 'append')
    expect(plan.drafts.map((d) => d.id)).toEqual(['a', 'b', 'old', undefined])
    expect(plan).toMatchObject({ matched: 1, added: 1, skipped: 1 })
  })

  it('does not reuse one question for two imported duplicates', () => {
    const plan = planImport(existing, [draft('What went well?'), draft('What went well?')], 'replace')
    expect(plan).toMatchObject({ matched: 1, skipped: 1 })
  })
})
