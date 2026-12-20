export function todayLocal(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function parseLocal(date: string): Date {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function formatDate(date: string, opts: { weekday?: boolean; year?: boolean } = {}): string {
  const d = parseLocal(date)
  const showYear = opts.year ?? d.getFullYear() !== new Date().getFullYear()
  return d.toLocaleDateString(undefined, {
    weekday: opts.weekday ? 'long' : undefined,
    month: 'short',
    day: 'numeric',
    year: showYear ? 'numeric' : undefined,
  })
}

export function formatTimestamp(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function daysSince(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
}
