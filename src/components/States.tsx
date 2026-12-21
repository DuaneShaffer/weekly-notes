import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { TopBar } from './TopBar'
import { errorText } from '../lib/errors'

export function Loading() {
  return <div className="loading">Loading…</div>
}

export function NotFound({ what }: { what: string }) {
  return (
    <div className="screen">
      <TopBar back={{ to: '/', label: 'Home' }} />
      <main className="content">
        <div className="empty">
          <h2>{what} not found</h2>
          <p>It may have been deleted, or replaced when a backup was restored.</p>
          <Link className="button primary block" to="/">
            Go to home
          </Link>
        </div>
      </main>
    </div>
  )
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <main className="content">
      <div className="callout warning">
        <p>
          <strong>Your data could not be read.</strong>
        </p>
        <p>{errorText(error, String(error))}</p>
        <p>Close the app completely and open it again. If this keeps happening, restore a backup from Settings.</p>
      </div>
    </main>
  )
}

export function ErrorCallout({ children }: { children: ReactNode }) {
  return (
    <div className="callout warning" role="alert">
      {children}
    </div>
  )
}
