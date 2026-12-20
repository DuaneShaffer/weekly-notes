import { openDB } from 'idb'
import { describe, expect, it } from 'vitest'
import { DB_NAME, getDB, withReconnect } from '../db/db'
import * as repo from '../db/repo'

describe('database', () => {
  it('upgrades a version 1 database and keeps its answers', async () => {
    const v1 = await openDB(DB_NAME, 1, {
      upgrade(db) {
        db.createObjectStore('projects', { keyPath: 'id' })
        db.createObjectStore('questions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        db.createObjectStore('sessions', { keyPath: 'id' }).createIndex('projectId', 'projectId')
        const answers = db.createObjectStore('answers', { keyPath: 'id' })
        answers.createIndex('sessionId', 'sessionId')
        answers.createIndex('questionId', 'questionId')
        answers.createIndex('sessionQuestion', ['sessionId', 'questionId'], { unique: true })
        db.createObjectStore('meta', { keyPath: 'key' })
      },
    })
    await v1.put('answers', { id: 'a1', projectId: 'p1', sessionId: 's1', questionId: 'q1', notes: 'kept' })
    v1.close()

    const db = await getDB()
    expect(db.version).toBe(2)
    expect((await db.getAllFromIndex('answers', 'projectId', 'p1')).map((a) => a.notes)).toEqual(['kept'])
  })

  it('reopens after the connection is closed underneath it', async () => {
    const project = await repo.createProject({ name: 'P' })
    ;(await getDB()).close()
    const found = await withReconnect(() => repo.getProject(project.id))
    expect(found?.name).toBe('P')
  })

  it('does not retry errors other than a lost connection', async () => {
    let calls = 0
    const failing = () => {
      calls++
      return Promise.reject(new Error('Project not found'))
    }
    await expect(withReconnect(failing)).rejects.toThrow('Project not found')
    expect(calls).toBe(1)
  })
})

describe('session summaries', () => {
  it('counts only answers to questions still in the project', async () => {
    const project = await repo.createProject({ name: 'P' })
    await repo.saveQuestions(project.id, [{ text: 'Keep', section: '' }, { text: 'Drop', section: '' }])
    const [keep, drop] = await repo.listQuestions(project.id)
    const session = await repo.createSession(project.id, { date: '2026-12-13' })
    await repo.saveAnswer(session.id, keep.id, 'a')
    await repo.saveAnswer(session.id, drop.id, 'b')
    await repo.saveQuestions(project.id, [{ id: keep.id, text: 'Keep', section: '' }])
    const [summary] = await repo.summarizeSessions([session])
    expect(summary).toMatchObject({ answered: 1, total: 1 })
  })
})
