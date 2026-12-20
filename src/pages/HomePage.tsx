import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { ChevronRight, Gear } from '../components/Icons'
import { LoadError, Loading } from '../components/States'
import { useQuery } from '../hooks/useQuery'
import { listProjects, listQuestions, listRecentSessions, listSessions } from '../db/repo'
import { getLastExportAt } from '../backup/backup'
import { daysSince, formatDate } from '../lib/dates'
import { isIos, isStandalone } from '../lib/platform'
import { SessionRow } from './SessionRow'

const BACKUP_NUDGE_DAYS = 14
const INSTALL_HINT_KEY = 'installHintDismissed'

async function loadHome() {
  const projects = await listProjects()
  const rows = await Promise.all(
    projects.map(async (project) => {
      const [questions, sessions] = await Promise.all([listQuestions(project.id), listSessions(project.id)])
      return { project, questionCount: questions.length, lastSession: sessions[0] }
    }),
  )
  const recent = await listRecentSessions(5)
  const lastExportAt = await getLastExportAt()
  const hasAnswers = recent.some((s) => s.answered > 0)
  return { rows, recent, lastExportAt, hasAnswers }
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

export function HomePage() {
  const { data, error } = useQuery(loadHome, [])
  const [installHint, setInstallHint] = useState(
    () => isIos() && !isStandalone() && localStorage.getItem(INSTALL_HINT_KEY) !== '1',
  )

  const backupDue =
    data?.hasAnswers && (!data.lastExportAt || daysSince(data.lastExportAt) >= BACKUP_NUDGE_DAYS)

  return (
    <div className="screen">
      <TopBar
        actions={
          <Link className="bar-button" to="/settings" aria-label="Settings">
            <Gear />
          </Link>
        }
      />
      {error ? (
        <LoadError error={error} />
      ) : !data ? (
        <Loading />
      ) : (
        <main className="content stack">
          <h1 className="large-title">Weekly Notes</h1>

          {installHint && (
            <div className="callout">
              <p>
                <strong>Install on your iPhone.</strong> Tap the Share button in Safari, then “Add to Home Screen”. The
                app then opens full screen and works offline.
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    localStorage.setItem(INSTALL_HINT_KEY, '1')
                    setInstallHint(false)
                  }}
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {backupDue && (
            <div className="callout">
              <p>
                {data.lastExportAt
                  ? `Your last backup was ${daysSince(data.lastExportAt)} days ago.`
                  : 'Your notes have not been backed up yet.'}{' '}
                Notes live only on this device. <Link to="/settings">Export a backup</Link>
              </p>
            </div>
          )}

          {data.rows.length === 0 ? (
            <div className="empty">
              <h2>Start your first project</h2>
              <p>
                Make one project for each recurring discussion. Import its questions from a PDF, then take notes each
                week.
              </p>
              <Link className="button primary block" to="/projects/new">
                Create project
              </Link>
            </div>
          ) : (
            <section>
              <div className="section-heading">
                <h2>Projects</h2>
                <Link to="/projects/new">New project</Link>
              </div>
              <ul className="list">
                {data.rows.map(({ project, questionCount, lastSession }) => (
                  <li key={project.id}>
                    <Link className="row" to={`/projects/${project.id}`}>
                      <span className="row-main">
                        <span className="row-title">{project.name}</span>
                        <span className="row-meta">
                          {plural(questionCount, 'question')}
                          {lastSession ? `, last met ${formatDate(lastSession.date)}` : ''}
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

          {data.recent.length > 0 && (
            <section>
              <div className="section-heading">
                <h2>Recent sessions</h2>
              </div>
              <ul className="list">
                {data.recent.map((summary) => (
                  <li key={summary.session.id}>
                    <SessionRow summary={summary} showProject />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </main>
      )}
    </div>
  )
}
