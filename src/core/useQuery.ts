import { useCallback, useEffect, useState } from 'react'

/** Kleine hulp om gegevens te laden: { data, error, loading, reload } */
export function useQuery<T>(fn: () => PromiseLike<{ data: T | null; error: { message: string } | null }>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const reload = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let alive = true
    setLoading(true)
    // mislukt het laden, dan blijft staan wat er al was (nooit een lege lijst alsof er niets is)
    Promise.resolve(fn()).then((r) => {
      if (!alive) return
      if (!r.error) setData(r.data)
      setError(r.error ? r.error.message : null)
      setLoading(false)
    }, (e: unknown) => {
      if (!alive) return
      setError(e instanceof Error ? e.message : String(e))
      setLoading(false)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  return { data, error, loading, reload }
}
