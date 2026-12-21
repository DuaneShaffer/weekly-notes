import { useEffect, useState, type DependencyList } from 'react'
import { onDataChange } from '../lib/events'
import { savesSettled } from './useAutosave'

interface QueryState<T> {
  data: T | undefined
  error: unknown
}

interface Loaded<T> extends QueryState<T> {
  deps: DependencyList
}

function sameDeps(a: DependencyList, b: DependencyList): boolean {
  return a.length === b.length && a.every((value, i) => Object.is(value, b[i]))
}

/**
 * Runs an IndexedDB read once pending autosaves land, and again whenever the
 * app writes data unless `reloadOnChange` is false. Data loaded for other deps
 * (an earlier route, say) is never returned, so a screen can't show one
 * record's data under another record's ID.
 */
export function useQuery<T>(
  load: () => Promise<T>,
  deps: DependencyList,
  { reloadOnChange = true }: { reloadOnChange?: boolean } = {},
): QueryState<T> {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => (reloadOnChange ? onDataChange(() => setVersion((v) => v + 1)) : undefined), [reloadOnChange])

  useEffect(() => {
    let cancelled = false
    const forDeps = deps
    savesSettled()
      .then(load)
      .then(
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
  return { data: current?.data, error: current?.error }
}
