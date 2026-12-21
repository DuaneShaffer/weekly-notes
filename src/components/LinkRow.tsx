import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from './Icons'

export function LinkRow({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link className="row" to={to}>
      {children}
      <span className="row-chevron">
        <ChevronRight />
      </span>
    </Link>
  )
}
