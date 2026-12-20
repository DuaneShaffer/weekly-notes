import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft } from './Icons'

interface TopBarProps {
  back?: { to: string; label: string }
  title?: ReactNode
  actions?: ReactNode
}

export function TopBar({ back, title, actions }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <div className="topbar-start">
          {back && (
            <Link className="bar-button back-button" to={back.to} aria-label={`Back to ${back.label}`}>
              <ChevronLeft />
              <span>{back.label}</span>
            </Link>
          )}
        </div>
        <div className="topbar-title">{title}</div>
        <div className="topbar-end">{actions}</div>
      </div>
    </header>
  )
}
