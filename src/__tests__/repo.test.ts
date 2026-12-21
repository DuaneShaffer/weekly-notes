import { describe, expect, it } from 'vitest'
import * as repo from '../db/repo'

describe('projects and questions', () => {
  it('saves questions in order and keeps IDs stable across edits', async () => {
    const project = await repo.createProject({ name: '  Study  ' })
    expect(project.name).toBe('Study')
    await repo.saveQuestions(project.id, [
      { text: 'First?', section: 'A' },
      { text: 'Second?', section: 'A' },
    ])
    const [first, second] = await repo.listQuestions(project.id)
    expect(first.text).toBe('First?')

    const result = await repo.saveQuestions(project.id, [
      { id: second.id, text: 'Second, reworded?', section: 'B' },
      { id: first.id, text: 'First?', section: 'A' },
      { text: '   ', section: '' },
    ])
    expect(result).toEqual({ created: 0, updated: 2, deleted: 0, archived: 0 })
    const after = await repo.listQuestions(project.id)
    expect(after.map((q) => q.id)).toEqual([second.id, first.id])
    expect(after[0].text).toBe('Second, reworded?')
  })

  it('archives a removed question that has answers and deletes one that does not', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [
      { text: 'Answered', section: '' },
      { text: 'Never answered', section: '' },
      { text: 'Stays', section: '' },
    ])
    const [answered, , stays] = await repo.listQuestions(project.id)
    const session = await repo.createSession(project.id)
    await repo.saveAnswer(session.id, answered.id, 'notes')

    const result = await repo.saveQuestions(project.id, [{ id: stays.id, text: 'Stays', section: '' }])
    expect(result.archived).toBe(1)
    expect(result.deleted).toBe(1)
    expect((await repo.listQuestions(project.id)).map((q) => q.text)).toEqual(['Stays'])
    const all = await repo.listQuestions(project.id, { includeArchived: true })
    expect(all.find((q) => q.id === answered.id)?.archived).toBe(true)
    expect(await repo.getQuestionHistory(answered.id)).toHaveLength(1)
  })

  it('keeps each question\'s source PDF', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'One', section: '' }, { text: 'Two', section: 'S', sourcePdf: 'week.pdf' }])
    const questions = await repo.listQuestions(project.id)
    expect(questions.map((q) => [q.text, q.order, q.sourcePdf])).toEqual([
      ['One', 0, ''],
      ['Two', 1, 'week.pdf'],
    ])
  })

  it('deletes a project with everything in it', async () => {
    const keep = await repo.createProject({ name: 'Keep' })
    const drop = await repo.createProject({ name: 'Drop' })
    for (const p of [keep, drop]) await repo.saveQuestions(p.id, [{ text: 'Q', section: '' }])
    const [dropQ] = await repo.listQuestions(drop.id)
    const [keepQ] = await repo.listQuestions(keep.id)
    const dropSession = await repo.createSession(drop.id)
    const keepSession = await repo.createSession(keep.id)
    await repo.saveAnswer(dropSession.id, dropQ.id, 'x')
    await repo.saveAnswer(keepSession.id, keepQ.id, 'y')

    await repo.deleteProject(drop.id)
    expect((await repo.getOverview(0)).projects.map((o) => o.project.name)).toEqual(['Keep'])
    expect(await repo.getSession(dropSession.id)).toBeUndefined()
    expect(await repo.getQuestionHistory(dropQ.id)).toEqual([])
    expect(await repo.getQuestionHistory(keepQ.id)).toHaveLength(1)
  })
})

describe('sessions and answers', () => {
  it('keeps one answer per session and never overwrites other sessions', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'Q', section: '' }])
    const [q] = await repo.listQuestions(project.id)
    const week1 = await repo.createSession(project.id, { date: '2026-12-06', title: 'Week 1' })
    const week2 = await repo.createSession(project.id, { date: '2026-12-13' })

    await repo.saveAnswer(week1.id, q.id, 'first draft')
    await repo.saveAnswer(week1.id, q.id, 'week one notes')
    await repo.saveAnswer(week2.id, q.id, 'week two notes')

    expect((await repo.getSessionAnswers(week1.id)).get(q.id)?.notes).toBe('week one notes')
    const history = await repo.getQuestionHistory(q.id)
    expect(history.map((h) => h.answer.notes)).toEqual(['week two notes', 'week one notes'])
    expect(history[1].session.title).toBe('Week 1')

    const beforeWeek2 = await repo.getQuestionHistory(q.id, { beforeSessionId: week2.id })
    expect(beforeWeek2.map((h) => h.answer.notes)).toEqual(['week one notes'])
    expect(await repo.getQuestionHistory(q.id, { beforeSessionId: week1.id })).toEqual([])
  })

  it('does not create an answer for empty notes and hides cleared answers from history', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'Q', section: '' }])
    const [q] = await repo.listQuestions(project.id)
    const session = await repo.createSession(project.id)
    await repo.saveAnswer(session.id, q.id, '   ')
    expect((await repo.getSessionAnswers(session.id)).size).toBe(0)

    await repo.saveAnswer(session.id, q.id, 'something')
    await repo.saveAnswer(session.id, q.id, '')
    expect(await repo.getQuestionHistory(q.id)).toEqual([])
    const [summary] = (await repo.getOverview(5)).recent
    expect(summary.answered).toBe(0)
    expect(summary.total).toBe(1)
  })

  it('deleting a session removes only its answers', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'Q', section: '' }])
    const [q] = await repo.listQuestions(project.id)
    const a = await repo.createSession(project.id, { date: '2026-01-01' })
    const b = await repo.createSession(project.id, { date: '2026-01-08' })
    await repo.saveAnswer(a.id, q.id, 'a')
    await repo.saveAnswer(b.id, q.id, 'b')
    await repo.deleteSession(a.id)
    expect((await repo.getQuestionHistory(q.id)).map((h) => h.answer.notes)).toEqual(['b'])
    expect((await repo.listSessions(project.id)).map((s) => s.id)).toEqual([b.id])
  })
})

describe('cleared notes', () => {
  it('deletes the answer, so a question with no remaining notes is deleted rather than archived', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'Only', section: '' }])
    const [question] = await repo.listQuestions(project.id)
    const session = await repo.createSession(project.id, { date: '2026-12-13' })
    await repo.saveAnswer(session.id, question.id, 'draft')
    await repo.saveAnswer(session.id, question.id, '  ')
    expect(await repo.getAnswer(session.id, question.id)).toBeUndefined()
    const result = await repo.saveQuestions(project.id, [])
    expect(result).toMatchObject({ deleted: 1, archived: 0 })
  })
})
