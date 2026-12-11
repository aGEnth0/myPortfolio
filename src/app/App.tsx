import { useEffect, useMemo } from 'react'

import { GlassToaster } from '@/components/liquid-glass/glass-toast'

import { Home } from '@/views/Home'
import { Photo } from '@/views/Photo'
import { Series } from '@/views/Series'

import { loadSeries } from './data'
import { Header } from './Header'
import { TINT } from './glass'
import { replace, useRoute } from './router'

export function App() {
  const series = useMemo(() => loadSeries(), [])
  const route = useRoute()
  const current = route.view === 'home' ? null : series.find((s) => s.id === route.id) ?? null

  // An unknown series in a link goes home rather than to a blank page.
  useEffect(() => {
    if (route.view !== 'home' && !current) replace({ view: 'home', id: '' })
  }, [route, current])

  // The home page and the viewer own the whole screen; the series page scrolls the window.
  useEffect(() => {
    const locked = route.view !== 'series'
    document.documentElement.classList.toggle('lock', locked)
    document.title = current ? `${current.title} — Chung Hanjun` : 'CHUNG HANJUN — Photography'
  }, [route.view, current])

  return (
    <>
      <Header series={series} route={route} />
      {route.view === 'home' || !current ? (
        <Home series={series} startId={route.view === 'home' ? route.id : ''} />
      ) : route.view === 'series' ? (
        <Series key={current.id} series={current} all={series} />
      ) : (
        <Photo series={current} n={route.n} />
      )}
      <GlassToaster tint={TINT.surface} side="top" align="center" aria-label="Notifications" />
    </>
  )
}
