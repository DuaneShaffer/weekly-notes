import { Link, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { HistoryList } from '../components/History'
import { LoadError, Loading, NotFound } from '../components/States'
import { useQuery } from '../hooks/useQuery'
import { getProject, getQuestion, getQuestionHistory, listQuestions, listSessions } from '../db/repo'
import { formatDate } from '../lib/dates'
import { termsFor } from '../lib/terms'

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
  const latest = sessions.at(0)
  const position = questions.findIndex((q) => q.id === questionId)
  return { question, project, history, latest, position }
}

export function QuestionPage() {
  const { questionId = '' } = useParams()
  const { data, error } = useQuery(() => loadQuestion(questionId), [questionId])

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Question" />

  const { question, project, history, latest, position } = data
  const openAnswer = latest && history.find((h) => h.session.id === latest.id)
  const earlier = history.filter((h) => h.session.id !== latest?.id)
  const terms = termsFor(project)
  const people = project.kind === 'people'

  return (
    <div className="screen">
      <TopBar
        back={{ to: `/projects/${project.id}`, label: project.name }}
        title={position < 0 ? `Removed ${terms.item}` : people ? '' : `Question ${position + 1}`}
      />
      <main className="content stack">
        <header>
          {question.section && <p className="question-section">{question.section}</p>}
          <h1 className="question-text">{question.text}</h1>
          {question.sourcePdf && <p className="subtitle small">From {question.sourcePdf}</p>}
          {question.archived && (
            <p className="subtitle small">
              This {terms.item} was removed from the project. Earlier notes are kept here.
            </p>
          )}
        </header>

        {latest && !question.archived && (
          <section className="panel">
            <h2>Latest session</h2>
            <p>
              {latest.title || formatDate(latest.date, { weekday: true })}
              {openAnswer ? '' : '. No notes yet.'}
            </p>
            {openAnswer && (
              <p className="history-notes" style={{ color: 'var(--pen)', marginBottom: 14 }}>
                {openAnswer.answer.notes}
              </p>
            )}
            <Link className="button primary block" to={`/sessions/${latest.id}/q/${question.id}`}>
              {openAnswer ? 'Edit notes' : 'Add notes'}
            </Link>
          </section>
        )}

        <section>
          <div className="section-heading">
            <h2>
              {latest ? terms.earlier : terms.all} <span className="count">{earlier.length || ''}</span>
            </h2>
          </div>
          <HistoryList entries={earlier} emptyText={latest ? terms.noEarlier : terms.noneYet} linkToSession />
        </section>
      </main>
    </div>
  )
}
