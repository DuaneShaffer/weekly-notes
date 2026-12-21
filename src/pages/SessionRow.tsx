import type { SessionSummary } from '../db/repo'
import { formatDate, sessionLabel } from '../lib/dates'
import { Check } from '../components/Icons'
import { LinkRow } from '../components/LinkRow'
import { termsFor } from '../lib/terms'

export function SessionRow({ summary, showProject }: { summary: SessionSummary; showProject?: boolean }) {
  const { session, project, answered, total } = summary
  const complete = total > 0 && answered >= total
  const heading = showProject ? project.name : sessionLabel(session)
  const detail = showProject
    ? [formatDate(session.date), session.title].filter(Boolean).join(', ')
    : session.title
      ? formatDate(session.date, { weekday: true })
      : ''
  const progress = `${termsFor(project).progress(answered, total)}${session.finishedAt ? ', finished' : ''}`

  return (
    <LinkRow to={`/sessions/${session.id}`}>
      <span className={`status-mark ${complete ? 'done' : ''}`} aria-hidden="true">
        {complete && <Check />}
      </span>
      <span className="row-main">
        <span className="row-title">{heading}</span>
        <span className="row-meta">{[detail, progress].filter(Boolean).join('. ')}</span>
      </span>
    </LinkRow>
  )
}
