import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { Gear } from '../components/Icons'
import { LinkRow } from '../components/LinkRow'
import { LoadError, Loading } from '../components/States'
import { useQuery } from '../hooks/useQuery'
import { getOverview } from '../db/repo'
import { getLastExportAt } from '../backup/backup'
import { daysSince, formatDate, formatDaysAgo } from '../lib/dates'
import { isIos, isStandalone } from '../lib/platform'
import { readLocal, writeLocal } from '../lib/storage'
import { termsFor } from '../lib/terms'
import { SessionRow } from './SessionRow'

const BACKUP_NUDGE_DAYS = 14
const INSTALL_HINT_KEY = 'installHintDismissed'

async function loadHome() {
  const [{ projects, recent }, lastExportAt] = await Promise.all([getOverview(5), getLastExportAt()])
  return { projects, recent, lastExportAt, hasAnswers: recent.some((s) => s.answered > 0) }
}

export function HomePage() {
  const { data, error } = useQuery(loadHome, [])
  const [installHint, setInstallHint] = useState(
    () => isIos() && !isStandalone() && readLocal(INSTALL_HINT_KEY) !== '1',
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
                <strong>Install on your iPhone first.</strong> Tap the Share button in Safari, then “Add to Home
                Screen”. The app then opens full screen and works offline. The installed app keeps its own notes, separate
                from Safari, so anything you add here won’t appear there unless you export a backup and restore it.
              </p>
              <div className="button-row">
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    writeLocal(INSTALL_HINT_KEY, '1')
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
                  ? `Your last backup was ${formatDaysAgo(data.lastExportAt)}.`
                  : 'Your notes have not been backed up yet.'}{' '}
                Notes live only on this device. <Link to="/settings">Export a backup</Link>
              </p>
            </div>
          )}

          {data.projects.length === 0 ? (
            <div className="empty">
              <h2>Start your first project</h2>
              <p>
                Make one project for each recurring discussion. Import its questions from a PDF, or list the people
                you pray for, then take notes each week.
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
                {data.projects.map(({ project, itemCount, lastSession }) => (
                  <li key={project.id}>
                    <LinkRow to={`/projects/${project.id}`}>
                      <span className="row-main">
                        <span className="row-title">{project.name}</span>
                        <span className="row-meta">
                          {termsFor(project).count(itemCount)}
                          {lastSession ? `, last met ${formatDate(lastSession.date)}` : ''}
                        </span>
                      </span>
                    </LinkRow>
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
