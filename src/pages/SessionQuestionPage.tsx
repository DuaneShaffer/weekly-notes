import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { NotesEditor } from '../components/NotesEditor'
import { HistoryList } from '../components/History'
import { LoadError, Loading, NotFound } from '../components/States'
import { useQuery } from '../hooks/useQuery'
import {
  answeredQuestionIds,
  getAnswer,
  getProject,
  getQuestion,
  getQuestionHistory,
  getSession,
  getSessionAnswers,
  listQuestions,
  listSessions,
  saveAnswer,
} from '../db/repo'
import type { Question } from '../db/types'
import { termsFor } from '../lib/terms'
import { formatDate } from '../lib/dates'

async function loadContext(sessionId: string) {
  const session = await getSession(sessionId)
  if (!session) return null
  const [project, questions, answers, sessions] = await Promise.all([
    getProject(session.projectId),
    listQuestions(session.projectId),
    getSessionAnswers(sessionId),
    listSessions(session.projectId),
  ])
  if (!project) return null
  const answered = answeredQuestionIds(answers.values())
  return { session, project, questions, answered, latest: sessions[0] }
}

export function SessionQuestionPage() {
  const { sessionId = '', questionId = '' } = useParams()
  const navigate = useNavigate()
  const context = useQuery(() => loadContext(sessionId), [sessionId])
  // The editor reads its stored value only when it mounts, and history excludes this session, so saves here don't change this.
  const current = useQuery(async () => {
    const [question, answer, history] = await Promise.all([
      getQuestion(questionId),
      getAnswer(sessionId, questionId),
      getQuestionHistory(questionId, { beforeSessionId: sessionId }),
    ])
    return question ? { question, answer, history } : null
  }, [sessionId, questionId], { reloadOnChange: false })

  if ((context.error && !context.data) || (current.error && !current.data)) {
    return <LoadError error={context.error ?? current.error} />
  }
  if (context.data === null) return <NotFound what="Session" />
  if (current.data === null) return <NotFound what="Question" />
  if (!context.data) return <Loading />

  const { session, project, questions, answered, latest } = context.data
  const newerSession = latest && latest.id !== session.id ? latest : undefined
  const terms = termsFor(project)
  const loaded = current.data && current.data.question.id === questionId ? current.data : undefined
  const question = questions.find((q) => q.id === questionId) ?? loaded?.question
  if (!question) return <Loading />
  const index = questions.findIndex((q) => q.id === question.id)
  const previous: Question | undefined = questions[index - 1]
  const next: Question | undefined = questions[index + 1]
  const go = (q: Question) => {
    navigate(`/sessions/${session.id}/q/${q.id}`, { replace: true })
    window.scrollTo(0, 0)
  }

  return (
    <div className="screen">
      <TopBar
        back={{ to: `/sessions/${session.id}`, label: 'Session' }}
        title={
          index >= 0 ? (
            <span className="question-counter">
              {index + 1} of {questions.length}
            </span>
          ) : (
            `Removed ${terms.item}`
          )
        }
      />
      <main className="content stack">
        <div>
          <p className="session-context">
            {formatDate(session.date, { weekday: true })}
            {session.title ? `, ${session.title}` : ''}
          </p>
          {newerSession && (
            <div className="callout warning">
              <p>
                This is an earlier session. Notes here are saved to {formatDate(session.date)}.{' '}
                <Link to={`/sessions/${newerSession.id}/q/${questionId}`} replace>
                  Go to {formatDate(newerSession.date)}
                </Link>
              </p>
            </div>
          )}
        </div>

        <nav className="progress-dots" aria-label={terms.Items}>
          {questions.map((q, i) => (
            <button
              key={q.id}
              type="button"
              className={`progress-dot ${answered.has(q.id) ? 'done' : ''} ${q.id === question.id ? 'current' : ''}`}
              aria-label={`${terms.label(q.text, i)}${answered.has(q.id) ? ', has notes' : ''}`}
              aria-current={q.id === question.id ? 'step' : undefined}
              onClick={() => go(q)}
            />
          ))}
        </nav>

        <header>
          {question.section && <p className="question-section">{question.section}</p>}
          <h1 className="question-text">{question.text}</h1>
        </header>

        {loaded && (
          <>
            <NotesEditor
              key={`${sessionId}:${questionId}`}
              draftKey={`answer:${sessionId}:${questionId}`}
              label={terms.notesLabel}
              initialValue={loaded.answer?.notes ?? ''}
              placeholder={terms.notesPlaceholder}
              save={(notes) => saveAnswer(sessionId, questionId, notes)}
            />

            <section>
              <div className="section-heading">
                <h2>
                  {terms.earlier} <span className="count">{loaded.history.length || ''}</span>
                </h2>
              </div>
              <HistoryList
                entries={loaded.history}
                emptyText={terms.noEarlier}
                linkToSession
              />
            </section>
          </>
        )}
      </main>

      <nav className="bottom-bar" aria-label={`${terms.Item} navigation`}>
        <div className="bottom-bar-inner">
          <button type="button" className="button" disabled={!previous} onClick={() => previous && go(previous)}>
            Previous
          </button>
          {next ? (
            <button type="button" className="button primary" onClick={() => go(next)}>
              Next
            </button>
          ) : (
            <Link className="button primary" to={`/sessions/${session.id}`}>
              Done
            </Link>
          )}
        </div>
      </nav>
    </div>
  )
}
