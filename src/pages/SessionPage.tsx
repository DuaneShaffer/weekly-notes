import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { ConfirmSheet, Sheet } from '../components/Sheet'
import { Check } from '../components/Icons'
import { LinkRow } from '../components/LinkRow'
import { QuestionList } from '../components/QuestionList'
import { SessionFields } from '../components/SessionFields'
import { LoadError, Loading, NotFound } from '../components/States'
import { NotesEditor } from '../components/NotesEditor'
import { useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import {
  answeredQuestionIds,
  deleteSession,
  getProject,
  getSession,
  getSessionAnswers,
  listQuestions,
  splitArchived,
  updateSession,
} from '../db/repo'
import { formatDate, formatTimestamp, sessionLabel } from '../lib/dates'
import { nowIso } from '../lib/ids'
import { termsFor } from '../lib/terms'

async function loadSession(sessionId: string) {
  const session = await getSession(sessionId)
  if (!session) return null
  const [project, all, answers] = await Promise.all([
    getProject(session.projectId),
    listQuestions(session.projectId, { includeArchived: true }),
    getSessionAnswers(sessionId),
  ])
  if (!project) return null
  const answered = answeredQuestionIds(answers.values())
  const { active: questions, archived } = splitArchived(all)
  return { session, project, questions, removed: archived.filter((q) => answered.has(q.id)), answers, answered }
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
  const nextQuestion = questions.find((q) => !answered.has(q.id))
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
    await updateSession(session.id, { finishedAt: finishing ? nowIso() : null })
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
          <h1 className="page-title">{sessionLabel(session)}</h1>
          <p className="subtitle">
            {session.title ? `${formatDate(session.date, { weekday: true })}. ` : ''}
            {session.finishedAt ? `Finished ${formatTimestamp(session.finishedAt)}.` : 'In progress.'}
          </p>
        </header>

        <div>
          <div className="progress-line">
            <span>{terms.progress(answeredCount, questions.length)}</span>
            <span className="progress-bar" role="presentation">
              <span style={{ width: `${percent}%` }} />
            </span>
          </div>
          {questions.length > 0 && (
            <Link
              className="button primary block"
              to={`/sessions/${session.id}/q/${(nextQuestion ?? questions[0]).id}`}
            >
              {nextQuestion
                ? `${answeredCount ? 'Continue' : 'Start'} with ${terms.label(nextQuestion.text, questions.indexOf(nextQuestion))}`
                : 'Review notes'}
            </Link>
          )}
        </div>

        <section>
          <div className="section-heading">
            <h2>{terms.Items}</h2>
          </div>
          <QuestionList questions={questions} to={(q) => `/sessions/${session.id}/q/${q.id}`}>
            {(q) => {
              const notes = answers.get(q.id)?.notes.trim()
              return (
                <>
                  <span className="row-main">
                    <span className="clamp-2">{q.text}</span>
                    {notes && <span className="row-meta pen clamp-2">{notes}</span>}
                  </span>
                  <span className={`status-mark ${notes ? 'done' : ''}`}>
                    {notes ? <Check /> : null}
                    <span className="visually-hidden">{notes ? 'Has notes' : 'No notes yet'}</span>
                  </span>
                </>
              )
            }}
          </QuestionList>
        </section>

        {removed.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>Removed since</h2>
            </div>
            <ul className="list">
              {removed.map((q) => (
                <li key={q.id}>
                  <LinkRow to={`/sessions/${session.id}/q/${q.id}`}>
                    <span className="row-main">
                      <span className="clamp-2">{q.text}</span>
                      <span className="row-meta pen clamp-2">{answers.get(q.id)?.notes}</span>
                    </span>
                  </LinkRow>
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
          <SessionFields date={date} title={title} onDate={setDate} onTitle={setTitle} />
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
        message={
          <p>This deletes the notes for {terms.count(answeredCount)} recorded in this session. It can’t be undone.</p>
        }
        confirmLabel="Delete session"
        danger
        onConfirm={remove}
        onCancel={() => setDeleteOpen(false)}
      />
    </div>
  )
}
