import { beforeEach, describe, expect, it } from 'vitest'
import { closeDB, DB_NAME } from '../db/db'
import * as repo from '../db/repo'
import { makeBackup, parseBackupText, validateBackup, BACKUP_FORMAT_VERSION } from '../backup/format'
import { getSnapshot, mergeData, readAllData, replaceAllData, undoLastRestore } from '../backup/store'

async function resetDB() {
  await closeDB()
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.deleteDatabase(DB_NAME)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}

async function seed(name: string, notes: string) {
  const project = await repo.createProject({ name })
  await repo.saveQuestions(project.id, [{ text: `${name} question`, section: '' }])
  const [question] = await repo.listQuestions(project.id)
  const session = await repo.createSession(project.id, { date: '2026-12-13' })
  await repo.saveAnswer(session.id, question.id, notes)
  return { project, question, session }
}

beforeEach(resetDB)

describe('backup format', () => {
  it('round-trips everything through JSON', async () => {
    await seed('Alpha', 'alpha notes')
    const data = await readAllData()
    const result = parseBackupText(JSON.stringify(makeBackup(data, '1.0.0')))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.backup.data).toEqual(data)
  })

  it('rejects files that are not backups', () => {
    expect(parseBackupText('not json')).toEqual({ ok: false, errors: ['The file is not valid JSON.'] })
    expect(validateBackup({ hello: 1 }).ok).toBe(false)
    expect(validateBackup(null).ok).toBe(false)
  })

  it('rejects backups from a newer format', () => {
    const result = validateBackup({ ...makeBackup({ projects: [], questions: [], sessions: [], answers: [] }, 'x'), formatVersion: BACKUP_FORMAT_VERSION + 1 })
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors[0]).toMatch(/newer version/)
  })

  it('reports bad fields and broken references', async () => {
    const { session } = await seed('Alpha', 'notes')
    const data = await readAllData()
    data.answers[0] = { ...data.answers[0], questionId: 'missing' }
    data.sessions.push({ ...session, id: 'orphan', projectId: 'nope' })
    ;(data.projects[0] as unknown as Record<string, unknown>).name = 42
    const result = validateBackup(makeBackup(data, 'x'))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.errors).toContain('projects[0].name is missing or invalid.')

    data.projects[0].name = 'fixed'
    const second = validateBackup(makeBackup(data, 'x'))
    expect(second.ok).toBe(false)
    if (!second.ok) {
      expect(second.errors.some((e) => e.includes('refers to a question'))).toBe(true)
      expect(second.errors.some((e) => e.includes('"orphan"'))).toBe(true)
    }
  })

  it('rejects duplicate IDs', async () => {
    await seed('Alpha', 'notes')
    const data = await readAllData()
    data.projects.push(data.projects[0])
    const result = validateBackup(makeBackup(data, 'x'))
    expect(result.ok).toBe(false)
  })
})

describe('restore', () => {
  it('replaces all data and can undo the replacement', async () => {
    await seed('Alpha', 'alpha notes')
    const backup = await readAllData()
    await resetDB()
    await seed('Beta', 'beta notes')
    const before = await readAllData()

    await replaceAllData(backup)
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Alpha'])
    expect((await getSnapshot())?.data).toEqual(before)

    await undoLastRestore()
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Beta'])
    expect(await getSnapshot()).toBeUndefined()
  })

  it('merges by keeping the newer copy of each record', async () => {
    const { session, question } = await seed('Alpha', 'old notes')
    const older = await readAllData()
    await new Promise((r) => setTimeout(r, 5))
    await repo.saveAnswer(session.id, question.id, 'newer local notes')
    await repo.createProject({ name: 'Local only' })

    const incomingProject = { ...older.projects[0], id: 'p2', name: 'From backup' }
    const incoming = { ...older, projects: [...older.projects, incomingProject] }
    const result = await mergeData(incoming)

    expect(result.added).toBe(1)
    expect((await repo.listProjects()).map((p) => p.name)).toEqual(['Alpha', 'From backup', 'Local only'])
    expect((await repo.getSessionAnswers(session.id)).get(question.id)?.notes).toBe('newer local notes')
  })

  it('merge resolves a second answer for the same session and question', async () => {
    const { session, question } = await seed('Alpha', 'local')
    const data = await readAllData()
    const otherCopy = { ...data.answers[0], id: 'other-device', notes: 'from other device', updatedAt: '2099-01-01T00:00:00.000Z' }
    await mergeData({ ...data, answers: [otherCopy] })
    const answers = await repo.getSessionAnswers(session.id)
    expect(answers.size).toBe(1)
    expect(answers.get(question.id)?.notes).toBe('from other device')
  })
})

describe('project kinds in backups', () => {
  it('keeps people projects and fills defaults for projects without a kind', async () => {
    await repo.createProject({ name: 'Prayer group', kind: 'people', notesLabel: 'Prayers & praises' })
    const data = await readAllData()
    const legacy = { ...data, projects: [...data.projects, { id: 'old', name: 'Old', description: '', createdAt: data.projects[0].createdAt, updatedAt: data.projects[0].updatedAt }] }
    const result = validateBackup(makeBackup(legacy as typeof data, 'x'))
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.backup.data.projects.map((p) => [p.name, p.kind, p.notesLabel])).toEqual([
        ['Prayer group', 'people', 'Prayers & praises'],
        ['Old', 'questions', ''],
      ])
    }
    const bad = { ...data, projects: [{ ...data.projects[0], kind: 'robots' }] }
    expect(validateBackup(makeBackup(bad as unknown as typeof data, 'x')).ok).toBe(false)
  })
})

describe('restore edge cases', () => {
  it('rejects timestamps that would not sort correctly as text', async () => {
    await seed('Alpha', 'notes')
    const data = await readAllData()
    data.projects[0].updatedAt = '2026-12-20T10:00:00+05:00'
    expect(validateBackup(makeBackup(data, 'x')).ok).toBe(false)
  })

  it('appends merged questions after the project’s current ones', async () => {
    const { project } = await seed('Alpha', 'notes')
    const data = await readAllData()
    const extra = { ...data.questions[0], id: 'from-other-device', text: 'New on the other device', order: 0 }
    await mergeData({ ...data, questions: [...data.questions, extra] })
    expect((await repo.listQuestions(project.id)).map((q) => q.text)).toEqual(['Alpha question', 'New on the other device'])
  })

  it('does not offer to undo an older restore after restoring into an empty device', async () => {
    await seed('Alpha', 'notes')
    const backup = await readAllData()
    await replaceAllData(backup)
    expect(await getSnapshot()).toBeDefined()
    await repo.deleteProject(backup.projects[0].id)
    await replaceAllData(backup)
    expect(await getSnapshot()).toBeUndefined()
  })
})

describe('restore atomicity', () => {
  it('leaves data and undo untouched when a replace fails part way', async () => {
    await seed('Alpha', 'alpha notes')
    const before = await readAllData()
    const broken = structuredClone(before)
    broken.projects.push({ ...broken.projects[0] })
    await expect(replaceAllData(broken)).rejects.toThrow()
    expect(await readAllData()).toEqual(before)
    expect(await getSnapshot()).toBeUndefined()
  })
})
