import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { Check, ChevronRight } from '../components/Icons'
import { LoadError, Loading, NotFound } from '../components/States'
import { NotesEditor } from '../components/NotesEditor'
import { useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { savesSettled } from '../hooks/useAutosave'
import { deleteSession, getProject, getSession, getSessionAnswers, listQuestions, updateSession } from '../db/repo'
import { formatDate, formatTimestamp } from '../lib/dates'
import { groupBySection } from '../lib/sections'
import { termsFor } from '../lib/terms'

async function loadSession(sessionId: string) {
  await savesSettled()
  const session = await getSession(sessionId)
  if (!session) return null
  const [project, all, answers] = await Promise.all([
    getProject(session.projectId),
    listQuestions(session.projectId, { includeArchived: true }),
    getSessionAnswers(sessionId),
  ])
  if (!project) return null
  const answered = new Set([...answers.values()].filter((a) => a.notes.trim()).map((a) => a.questionId))
  const questions = all.filter((q) => !q.archived)
  const removed = all.filter((q) => q.archived && answered.has(q.id))
  return { session, project, questions, removed, answers, answered }
}

export function SessionPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error } = useQuery(() => loadSession(sessionId), [sessionId])
  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [date, setDate] = useState('')
  const [title, setTitle] = useState('')

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Session" />

  const { session, project, questions, removed, answers, answered } = data
  const answeredCount = questions.filter((q) => answered.has(q.id)).length
  const nextQuestion = questions.find((q) => !answered.has(q.id)) ?? questions[0]
  const terms = termsFor(project)
  const percent = questions.length ? Math.round((answeredCount / questions.length) * 100) : 0

  function openEdit() {
    setDate(session.date)
    setTitle(session.title)
    setEditOpen(true)
  }

  async function saveDetails(event: FormEvent) {
    event.preventDefault()
    await updateSession(session.id, { date, title: title.trim() })
    setEditOpen(false)
    toast('Session details saved')
  }

  async function toggleFinished() {
    const finishing = !session.finishedAt
    await updateSession(session.id, { finishedAt: finishing ? new Date().toISOString() : null })
    if (finishing) {
      toast('Session finished')
      navigate(`/projects/${project.id}`)
    }
  }

  async function remove() {
    await deleteSession(session.id)
    toast('Session deleted')
    navigate(`/projects/${project.id}`, { replace: true })
  }

  return (
    <div className="screen">
      <TopBar
        back={{ to: `/projects/${project.id}`, label: project.name }}
        actions={
          <button type="button" className="bar-button" onClick={openEdit}>
            Edit
          </button>
        }
      />
      <main className="content stack">
        <header>
          <h1 className="page-title">{session.title || formatDate(session.date, { weekday: true })}</h1>
          <p className="subtitle">
            {session.title ? `${formatDate(session.date, { weekday: true })}. ` : ''}
            {session.finishedAt ? `Finished ${formatTimestamp(session.finishedAt)}.` : 'In progress.'}
          </p>
        </header>

        <div>
          <div className="progress-line">
            <span>
              {terms.progress(answeredCount, questions.length)}
            </span>
            <span className="progress-bar" role="presentation">
              <span style={{ width: `${percent}%` }} />
            </span>
          </div>
          {nextQuestion && (
            <Link
              className="button primary block"
              style={{ marginTop: 14 }}
              to={`/sessions/${session.id}/q/${nextQuestion.id}`}
            >
              {answeredCount === 0
                ? `Start with ${project.kind === 'people' ? nextQuestion.text : 'question 1'}`
                : answeredCount < questions.length
                  ? `Continue with ${project.kind === 'people' ? nextQuestion.text : `question ${questions.indexOf(nextQuestion) + 1}`}`
                  : 'Review notes'}
            </Link>
          )}
        </div>

        <section>
          <div className="section-heading">
            <h2>{terms.Items}</h2>
          </div>
          <ul className="list">
            {groupBySection(questions).map((group) => (
              <li key={group.key}>
                {group.section && <div className="list-group-label">{group.section}</div>}
                <ul className="list">
                  {group.items.map(({ item: q, index }) => {
                    const notes = answers.get(q.id)?.notes.trim()
                    return (
                      <li key={q.id}>
                        <Link className="row" to={`/sessions/${session.id}/q/${q.id}`}>
                          <span className="q-number">{index + 1}</span>
                          <span className="row-main">
                            <span className="clamp-2">{q.text}</span>
                            {notes && <span className="row-meta clamp-2" style={{ color: 'var(--pen)' }}>{notes}</span>}
                          </span>
                          <span className={`status-mark ${notes ? 'done' : ''}`}>
                            {notes ? <Check /> : null}
                            <span className="visually-hidden">{notes ? 'Has notes' : 'No notes yet'}</span>
                          </span>
                          <span className="row-chevron">
                            <ChevronRight />
                          </span>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </section>

        {removed.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>Removed since</h2>
            </div>
            <ul className="list">
              {removed.map((q) => (
                <li key={q.id}>
                  <Link className="row" to={`/sessions/${session.id}/q/${q.id}`}>
                    <span className="row-main">
                      <span className="clamp-2">{q.text}</span>
                      <span className="row-meta clamp-2" style={{ color: 'var(--pen)' }}>
                        {answers.get(q.id)?.notes}
                      </span>
                    </span>
                    <span className="row-chevron">
                      <ChevronRight />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <NotesEditor
          key={session.id}
          draftKey={`session:${session.id}`}
          label="General session notes"
          initialValue={session.notes}
          placeholder={`Anything that doesn’t belong to one ${terms.item}`}
          save={(notes) => updateSession(session.id, { notes })}
        />

        <button type="button" className="button block" onClick={toggleFinished}>
          {session.finishedAt ? 'Mark as in progress' : 'Finish session'}
        </button>
      </main>

      <Sheet open={editOpen} onClose={() => setEditOpen(false)} label="Edit session">
        <form onSubmit={saveDetails}>
          <h2>Edit session</h2>
          <label className="field">
            <span className="field-label">Date</span>
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <label className="field">
            <span className="field-label">Title</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" />
          </label>
          <div className="sheet-actions">
            <button type="submit" className="button primary block" disabled={!date}>
              Save details
            </button>
            <button
              type="button"
              className="button danger block"
              onClick={() => {
                setEditOpen(false)
                setDeleteOpen(true)
              }}
            >
              Delete session
            </button>
            <button type="button" className="button plain block" onClick={() => setEditOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Sheet>

      <ConfirmSheet
        open={deleteOpen}
        title="Delete this session?"
        message={<p>This deletes the notes for {terms.count(answeredCount)} recorded in this session. It can’t be undone.</p>}
        confirmLabel="Delete session"
        danger
        onConfirm={remove}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}
