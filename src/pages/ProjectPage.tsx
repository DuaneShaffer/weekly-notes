import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { Sheet } from '../components/Sheet'
import { LinkRow } from '../components/LinkRow'
import { QuestionList } from '../components/QuestionList'
import { SessionFields } from '../components/SessionFields'
import { LoadError, Loading, NotFound } from '../components/States'
import { LONG_TOAST_MS, useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { createSession, getProject, listQuestions, listSessions, splitArchived, summarizeSessions } from '../db/repo'
import { todayLocal } from '../lib/dates'
import { termsFor } from '../lib/terms'
import { SessionRow } from './SessionRow'
import { errorText } from '../lib/errors'

async function loadProject(projectId: string) {
  const project = await getProject(projectId)
  if (!project) return null
  const [all, sessions] = await Promise.all([
    listQuestions(projectId, { includeArchived: true }),
    listSessions(projectId).then(summarizeSessions),
  ])
  const { active, archived } = splitArchived(all)
  return { project, questions: active, removed: archived, sessions }
}

export function ProjectPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error } = useQuery(() => loadProject(projectId), [projectId])
  const [startOpen, setStartOpen] = useState(false)
  const [date, setDate] = useState(todayLocal)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Project" />

  const { project, questions, removed, sessions } = data
  const today = sessions.find((s) => s.session.date === todayLocal())
  const terms = termsFor(project)

  async function start(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      const session = await createSession(project.id, { date, title })
      navigate(`/sessions/${session.id}/q/${questions[0].id}`)
    } catch (e) {
      setBusy(false)
      toast(`The session was not started: ${errorText(e, 'unknown error')}`, LONG_TOAST_MS)
    }
  }

  function openStart() {
    setDate(todayLocal())
    setTitle('')
    setBusy(false)
    setStartOpen(true)
  }

  return (
    <div className="screen">
      <TopBar
        back={{ to: '/', label: 'Home' }}
        actions={
          <Link className="bar-button" to={`/projects/${project.id}/edit`}>
            Edit
          </Link>
        }
      />
      <main className="content stack">
        <header>
          <h1 className="page-title">{project.name}</h1>
          {project.description && <p className="subtitle">{project.description}</p>}
        </header>

        {questions.length === 0 ? (
          !terms.canImport ? (
            <div className="empty">
              <h2>Add the people in your group</h2>
              <p>Each session you’ll step through them one by one, with their earlier entries underneath.</p>
              <Link className="button primary block" to={`/projects/${project.id}/questions`}>
                Add people
              </Link>
            </div>
          ) : (
            <div className="empty">
              <h2>Add this project’s questions</h2>
              <p>Import them from a PDF and check the results, or type them in yourself.</p>
              <Link className="button primary block" to={`/projects/${project.id}/import`}>
                Import from PDF
              </Link>
              <Link className="button block" to={`/projects/${project.id}/questions`}>
                Write questions
              </Link>
            </div>
          )
        ) : today ? (
          <div className="button-row">
            <Link className="button primary" to={`/sessions/${today.session.id}`}>
              Continue today’s session
            </Link>
            <button type="button" className="button fixed" onClick={openStart}>
              New
            </button>
          </div>
        ) : (
          <button type="button" className="button primary block" onClick={openStart}>
            Start new session
          </button>
        )}

        {sessions.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>
                Sessions <span className="count">{sessions.length}</span>
              </h2>
            </div>
            <ul className="list">
              {sessions.map((summary) => (
                <li key={summary.session.id}>
                  <SessionRow summary={summary} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {questions.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>
                {terms.Items} <span className="count">{questions.length}</span>
              </h2>
              <span className="heading-links">
                {terms.canImport && <Link to={`/projects/${project.id}/import`}>Import</Link>}
                <Link to={`/projects/${project.id}/questions`}>Edit</Link>
              </span>
            </div>
            <QuestionList questions={questions} to={(q) => `/questions/${q.id}`}>
              {(q) => <span className="row-main clamp-2">{q.text}</span>}
            </QuestionList>
          </section>
        )}
        {removed.length > 0 && (
          <details>
            <summary>
              Removed {terms.items} with earlier notes ({removed.length})
            </summary>
            <ul className="list">
              {removed.map((q) => (
                <li key={q.id}>
                  <LinkRow to={`/questions/${q.id}`}>
                    <span className="row-main clamp-2">{q.text}</span>
                  </LinkRow>
                </li>
              ))}
            </ul>
          </details>
        )}
      </main>

      <Sheet open={startOpen} onClose={() => setStartOpen(false)} label="Start new session">
        <form onSubmit={start}>
          <h2>Start new session</h2>
          <p>
            {terms.count(questions.length)} in {project.name}.
          </p>
          <SessionFields
            date={date}
            title={title}
            onDate={setDate}
            onTitle={setTitle}
            titlePlaceholder="Optional, such as “Chapter 4”"
          />
          <div className="sheet-actions">
            <button type="submit" className="button primary block" disabled={busy || !date}>
              Start session
            </button>
            <button type="button" className="button plain block" onClick={() => setStartOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  )
}
