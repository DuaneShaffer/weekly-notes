import { useEffect, useState, type DependencyList } from 'react'
import { onDataChange } from '../lib/events'
import { withReconnect } from '../db/db'

export interface QueryState<T> {
  data: T | undefined
  error: unknown
  loading: boolean
}

interface Loaded<T> {
  deps: DependencyList
  data: T | undefined
  error: unknown
}

function sameDeps(a: DependencyList, b: DependencyList): boolean {
  return a.length === b.length && a.every((value, i) => Object.is(value, b[i]))
}

/**
 * Runs an IndexedDB read and re-runs it whenever the app writes data. Data
 * loaded for other deps (an earlier route, say) is never returned, so a
 * screen can't show one record's data under another record's ID.
 */
export function useQuery<T>(load: () => Promise<T>, deps: DependencyList): QueryState<T> {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => onDataChange(() => setVersion((v) => v + 1)), [])

  useEffect(() => {
    let cancelled = false
    const forDeps = deps
    withReconnect(load).then(
      (data) => !cancelled && setLoaded({ deps: forDeps, data, error: undefined }),
      (error) =>
        !cancelled &&
        setLoaded((prev) => ({ deps: forDeps, data: prev && sameDeps(prev.deps, forDeps) ? prev.data : undefined, error })),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const current = loaded && sameDeps(loaded.deps, deps) ? loaded : null
  return { data: current?.data, error: current?.error, loading: !current }
}
