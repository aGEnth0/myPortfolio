import { useCallback, useEffect, useState } from 'react'
import { getProject } from '../lib/db'
import { putProject } from '../lib/db'
import { touch } from '../lib/project'
import type { FontProject } from '../types/project'

export function useProject(id: string | undefined) {
  const [project, setProject] = useState<FontProject | null | undefined>(undefined)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let alive = true
    setProject(undefined)
    if (!id) return
    getProject(id).then(
      (p) => alive && setProject(p ?? null),
      (e) => alive && setError(String(e)),
    )
    return () => {
      alive = false
    }
  }, [id])

  /** Show a new version of the project at once, then persist it. */
  const save = useCallback(async (next: FontProject) => {
    const saved = touch(next)
    setProject(saved)
    try {
      await putProject(saved)
    } catch (e) {
      setError(`브라우저 저장소에 저장하지 못했습니다: ${String(e)}`)
      throw e
    }
    return saved
  }, [])

  return { project, error, save }
}
