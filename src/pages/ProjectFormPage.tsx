import { useState, type FormEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { ConfirmSheet } from '../components/Sheet'
import { Loading, NotFound } from '../components/States'
import { useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { createProject, deleteProject, getProject, listQuestions, listSessions, updateProject } from '../db/repo'
import type { Project, ProjectKind } from '../db/types'
import { defaultNotesLabel, termsFor } from '../lib/terms'
import { requestPersistentStorage } from '../lib/platform'
import { errorText } from '../lib/errors'

export function NewProjectPage() {
  return <ProjectForm />
}

export function EditProjectPage() {
  const { projectId = '' } = useParams()
  const { data: project, loading } = useQuery(() => getProject(projectId), [projectId])
  if (loading && !project) return <Loading />
  if (!project) return <NotFound what="Project" />
  return <ProjectForm project={project} />
}

function ProjectForm({ project }: { project?: Project }) {
  const navigate = useNavigate()
  const toast = useToast()
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [kind, setKind] = useState<ProjectKind>(project?.kind ?? 'questions')
  const [notesLabel, setNotesLabel] = useState(project?.notesLabel ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { data: counts } = useQuery(async () => {
    if (!project) return undefined
    const [questions, sessions] = await Promise.all([listQuestions(project.id), listSessions(project.id)])
    return { questions: questions.length, sessions: sessions.length }
  }, [project?.id])

  const backTo = project ? `/projects/${project.id}` : '/'

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    setBusy(true)
    setError('')
    try {
      if (project) {
        await updateProject(project.id, { name: name.trim(), description: description.trim(), notesLabel: notesLabel.trim() })
        toast('Project saved')
        navigate(backTo, { replace: true })
      } else {
        const created = await createProject({ name, description, kind, notesLabel })
        void requestPersistentStorage()
        navigate(`/projects/${created.id}`, { replace: true })
      }
    } catch (e) {
      setError(errorText(e, 'The project could not be saved.'))
      setBusy(false)
    }
  }

  async function remove() {
    if (!project) return
    setBusy(true)
    try {
      await deleteProject(project.id)
      toast(`Deleted ${project.name}`)
      navigate('/', { replace: true })
    } catch (e) {
      setBusy(false)
      setError(errorText(e, 'The project could not be deleted.'))
    }
  }

  return (
    <div className="screen">
      <TopBar
        back={{ to: backTo, label: project ? project.name : 'Home' }}
        title={project ? 'Edit project' : 'New project'}
      />
      <main className="content stack">
        <form onSubmit={submit}>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Tuesday book group"
              autoFocus={!project}
              required
              maxLength={120}
            />
          </label>
          {!project && (
            <fieldset className="field" style={{ border: 0, padding: 0, margin: '16px 0 0' }}>
              <legend className="field-label">What will you take notes on?</legend>
              <div className="list">
                <label className="radio-row">
                  <input type="radio" name="kind" checked={kind === 'questions'} onChange={() => setKind('questions')} />
                  <span>
                    Discussion questions
                    <span className="row-meta">The same questions each session, often from a PDF</span>
                  </span>
                </label>
                <label className="radio-row" style={{ borderTop: '1px solid var(--rule)' }}>
                  <input type="radio" name="kind" checked={kind === 'people'} onChange={() => setKind('people')} />
                  <span>
                    People
                    <span className="row-meta">Notes for each person every session, like prayers and praises</span>
                  </span>
                </label>
              </div>
            </fieldset>
          )}
          <label className="field">
            <span className="field-label">Heading for notes</span>
            <input
              className="input"
              value={notesLabel}
              onChange={(e) => setNotesLabel(e.target.value)}
              placeholder={defaultNotesLabel(kind)}
              maxLength={60}
            />
            <span className="field-hint">Shown above each {project ? termsFor(project).item : kind === 'people' ? 'person' : 'question'}’s notes. Leave blank for “{defaultNotesLabel(kind)}”.</span>
          </label>
          <label className="field">
            <span className="field-label">Description</span>
            <textarea
              className="textarea"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional"
            />
          </label>
          {error && (
            <div className="callout warning" style={{ marginTop: 16 }}>
              <p>{error}</p>
            </div>
          )}
          <div style={{ marginTop: 24 }}>
            <button type="submit" className="button primary block" disabled={busy || !name.trim()}>
              {project ? 'Save project' : 'Create project'}
            </button>
          </div>
        </form>

        {project && (
          <section className="panel">
            <h2>Delete project</h2>
            <p>Deletes the project with all its {termsFor(project).items}, sessions and notes.</p>
            <button type="button" className="button danger block" onClick={() => setConfirmDelete(true)}>
              Delete project
            </button>
          </section>
        )}
      </main>

      <ConfirmSheet
        open={confirmDelete}
        title={`Delete ${project?.name ?? 'project'}?`}
        message={
          <p>
            This deletes {project ? termsFor(project).count(counts?.questions ?? 0) : ''} and {counts?.sessions ?? 0} sessions with all their notes. It
            can’t be undone. Export a backup from Settings first if you might need them.
          </p>
        }
        confirmLabel="Delete project"
        danger
        busy={busy}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  )
}
