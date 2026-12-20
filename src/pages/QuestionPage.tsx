import { Link, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { HistoryList } from '../components/History'
import { LoadError, Loading, NotFound } from '../components/States'
import { useQuery } from '../hooks/useQuery'
import { getProject, getQuestion, getQuestionHistory, listQuestions, listSessions } from '../db/repo'
import { formatDate } from '../lib/dates'

async function loadQuestion(questionId: string) {
  const question = await getQuestion(questionId)
  if (!question) return null
  const project = await getProject(question.projectId)
  if (!project) return null
  const [history, sessions, questions] = await Promise.all([
    getQuestionHistory(questionId),
    listSessions(project.id),
    listQuestions(project.id),
  ])
  const openSession = sessions.find((s) => !s.finishedAt)
  const position = questions.findIndex((q) => q.id === questionId)
  return { question, project, history, openSession, position }
}

export function QuestionPage() {
  const { questionId = '' } = useParams()
  const { data, error } = useQuery(() => loadQuestion(questionId), [questionId])

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Question" />

  const { question, project, history, openSession, position } = data
  const openAnswer = openSession && history.find((h) => h.session.id === openSession.id)
  const earlier = history.filter((h) => h.session.id !== openSession?.id)

  return (
    <div className="screen">
      <TopBar
        back={{ to: `/projects/${project.id}`, label: project.name }}
        title={position >= 0 ? `Question ${position + 1}` : 'Archived question'}
      />
      <main className="content stack">
        <header>
          {question.section && <p className="question-section">{question.section}</p>}
          <h1 className="question-text">{question.text}</h1>
          {question.archived && (
            <p className="subtitle small">This question was removed from the project. Its answers are kept here.</p>
          )}
        </header>

        {openSession && !question.archived && (
          <section className="panel">
            <h2>Current session</h2>
            <p>
              {openSession.title || formatDate(openSession.date, { weekday: true })}
              {openAnswer ? '' : '. No notes yet.'}
            </p>
            {openAnswer && (
              <p className="history-notes" style={{ color: 'var(--pen)', marginBottom: 14 }}>
                {openAnswer.answer.notes}
              </p>
            )}
            <Link className="button primary block" to={`/sessions/${openSession.id}/q/${question.id}`}>
              {openAnswer ? 'Edit notes' : 'Add notes'}
            </Link>
          </section>
        )}

        <section>
          <div className="section-heading">
            <h2>
              {openSession ? 'Earlier answers' : 'All answers'} <span className="count">{earlier.length || ''}</span>
            </h2>
          </div>
          <HistoryList entries={earlier} emptyText="No sessions have notes for this question yet." linkToSession />
        </section>
      </main>
    </div>
  )
}
