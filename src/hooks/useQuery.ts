import { useEffect, useState, type DependencyList } from 'react'
import { onDataChange } from '../lib/events'

export interface QueryState<T> {
  data: T | undefined
  error: unknown
  loading: boolean
}

/** Runs an IndexedDB read and re-runs it whenever the app writes data. */
export function useQuery<T>(load: () => Promise<T>, deps: DependencyList): QueryState<T> {
  const [state, setState] = useState<QueryState<T>>({ data: undefined, error: undefined, loading: true })
  const [version, setVersion] = useState(0)

  useEffect(() => onDataChange(() => setVersion((v) => v + 1)), [])

  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setState({ data, error: undefined, loading: false }),
      (error) => !cancelled && setState((s) => ({ data: s.data, error, loading: false })),
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  return state
}
