import { useState } from 'react'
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

const INITIAL_COUNT = 8

export function HistoryList({ entries, emptyText, linkToSession }: HistoryListProps) {
  const [showAll, setShowAll] = useState(false)
  if (entries.length === 0) return <p className="history-empty">{emptyText}</p>
  const shown = showAll ? entries : entries.slice(0, INITIAL_COUNT)
  return (
    <>
    <ol className="history">
      {shown.map(({ answer, session }) => (
        <li key={answer.id} className="history-entry">
          <DateRail date={session.date} />
          <div className="history-body">
            {session.title && <p className="history-title">{session.title}</p>}
            <p className="history-notes">{answer.notes}</p>
            {linkToSession && (
              <Link className="history-link" to={`/sessions/${session.id}/q/${answer.questionId}`}>
                Open that session
              </Link>
            )}
          </div>
        </li>
      ))}
    </ol>
    {shown.length < entries.length && (
      <button type="button" className="button block plain" onClick={() => setShowAll(true)}>
        Show all {entries.length}
      </button>
    )}
    </>
  )
}
