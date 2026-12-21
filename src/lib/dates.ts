import type { Session } from '../db/types'

export function todayLocal(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseLocal(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function formatter(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = JSON.stringify(options)
  let cached = formatters.get(key)
  if (!cached) {
    cached = new Intl.DateTimeFormat(undefined, options)
    formatters.set(key, cached)
  }
  return cached
}

export function formatDate(date: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseLocal(date)
  const showYear = opts.year ?? d.getFullYear() !== new Date().getFullYear()
  return formatter({
    weekday: opts.weekday ? 'long' : undefined,
    month: 'short',
    day: 'numeric',
    year: showYear ? 'numeric' : undefined,
  }).format(d)
}

export function formatTimestamp(iso: string): string {
  return formatter({ month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
    new Date(iso),
  )
}

export function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}

export function formatDaysAgo(iso: string): string {
  const days = daysSince(iso)
  if (days <= 0) return 'today'
  return days === 1 ? 'yesterday' : `${days} days ago`
}

export function sessionLabel(session: Pick<Session, 'title' | 'date'>): string {
  return session.title || formatDate(session.date, { weekday: true })
}
