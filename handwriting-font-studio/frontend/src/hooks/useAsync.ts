import { useCallback, useEffect, useRef, useState } from 'react'

export interface AsyncState<T> {
  data: T | undefined
  error: Error | undefined
  loading: boolean
  reload: () => void
}

/** Runs `fn` when `deps` change; the latest call wins. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]): AsyncState<T> {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<Error>()
  const [loading, setLoading] = useState(true)
  const [tick, setTick] = useState(0)
  const call = useRef(0)

  useEffect(() => {
    const id = ++call.current
    setLoading(true)
    setData(undefined) // never show results that belong to the previous inputs
    setError(undefined)
    fn().then(
      (value) => {
        if (id === call.current) {
          setData(value)
          setLoading(false)
        }
      },
      (err: unknown) => {
        if (id === call.current) {
          setError(err instanceof Error ? err : new Error(String(err)))
          setLoading(false)
        }
      },
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])

  const reload = useCallback(() => setTick((t) => t + 1), [])
  return { data, error, loading, reload }
}
