import { useEffect, useState } from 'react'
import { api } from '../api/client'

/** Small indicator of whether the backend answers. Rechecks every 15 seconds. */
export function ApiStatus() {
  const [state, setState] = useState<'checking' | 'up' | 'down'>('checking')
  const [version, setVersion] = useState('')
  useEffect(() => {
    let alive = true
    const check = () =>
      api.health().then(
        (h) => {
          if (!alive) return
          setState('up')
          setVersion(h.version)
        },
        () => alive && setState('down'),
      )
    check()
    const t = setInterval(check, 15000)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  const dot = state === 'up' ? 'bg-emerald-500' : state === 'down' ? 'bg-red-500' : 'bg-stone-400'
  const text = state === 'up' ? `API 연결됨 v${version}` : state === 'down' ? 'API 연결 안 됨' : 'API 확인 중'
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-stone-500" title="백엔드 FastAPI 서버 상태">
      <span className={`h-2 w-2 rounded-full ${dot}`} /> {text}
    </span>
  )
}
