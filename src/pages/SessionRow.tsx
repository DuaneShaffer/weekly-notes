import { Link } from 'react-router-dom'
import type { SessionSummary } from '../db/repo'
import { formatDate } from '../lib/dates'
import { Check, ChevronRight } from '../components/Icons'
import { termsFor } from '../lib/terms'

export function SessionRow({ summary, showProject }: { summary: SessionSummary; showProject?: boolean }) {
  const { session, project, answered, total } = summary
  const complete = total > 0 && answered >= total
  const heading = showProject ? project.name : session.title || formatDate(session.date, { weekday: true })
  const detail = showProject
    ? [formatDate(session.date), session.title].filter(Boolean).join(', ')
    : session.title
      ? formatDate(session.date, { weekday: true })
      : ''
  const progress = `${termsFor(project).progress(answered, total)}${session.finishedAt ? ', finished' : ''}`

  return (
    <Link className="row" to={`/sessions/${session.id}`}>
      <span className={`status-mark ${complete ? 'done' : ''}`} aria-hidden="true">
        {complete && <Check />}
      </span>
      <span className="row-main">
        <span className="row-title">{heading}</span>
        <span className="row-meta">{[detail, progress].filter(Boolean).join('. ')}</span>
      </span>
      <span className="row-chevron">
        <ChevronRight />
      </span>
    </Link>
  )
}
