import type { ReactNode } from 'react'
import type { Question } from '../db/types'
import { groupBySection } from '../lib/sections'
import { LinkRow } from './LinkRow'

interface QuestionListProps {
  questions: Question[]
  to: (question: Question) => string
  children: (question: Question) => ReactNode
  numbered?: boolean
}

export function QuestionList({ questions, to, children, numbered = true }: QuestionListProps) {
  return (
    <ul className="list">
      {groupBySection(questions).map((group) => (
        <li key={group.key}>
          {group.section && <div className="list-group-label">{group.section}</div>}
          <ul className="list">
            {group.items.map(({ item: q, index }) => (
              <li key={q.id}>
                <LinkRow to={to(q)}>
                  {numbered && <span className="q-number">{index + 1}</span>}
                  {children(q)}
                </LinkRow>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
