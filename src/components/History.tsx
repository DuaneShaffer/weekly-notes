import { Link } from 'react-router-dom'
import type { HistoryEntry } from '../db/repo'

function DateRail({ date }: { date: string }) {
  const [y, m, d] = date.split('-').map(Number)
  const value = new Date(y, m - 1, d)
  const dayMonth = value.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  return (
    <div className="history-date">
      {dayMonth}
      <span className="year">{y}</span>
    </div>
  )
}

interface HistoryListProps {
  entries: HistoryEntry[]
  emptyText: string
  linkToSession?: boolean
}

export function HistoryList({ entries, emptyText, linkToSession }: HistoryListProps) {
  if (entries.length === 0) return <p className="history-empty">{emptyText}</p>
  return (
    <ol className="history">
      {entries.map(({ answer, session }) => (
        <li key={answer.id} className="history-entry">
          <DateRail date={session.date} />
          <div className="history-body">
            {session.title && <p className="history-title">{session.title}</p>}
            <p className="history-notes">{answer.notes}</p>
            {linkToSession && (
              <Link className="history-link" to={`/sessions/${session.id}/q/${answer.questionId}`}>
                Open in that session
              </Link>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
