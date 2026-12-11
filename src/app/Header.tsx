import { HugeiconsIcon } from '@hugeicons/react'
import { InstagramIcon, Menu01Icon } from '@hugeicons/core-free-icons'

import { GlassButton } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'

import type { Series } from './data'
import { go, home, type Route } from './router'
import { TINT } from './glass'

export const IG_URL = 'https://www.instagram.com/chnghnjn/'

// One 48 px row across the top. The name goes home; the index grows out of its button into
// the list of every series; Instagram stands apart. On the home page the row floats over the
// photographs, so the clear glass bends them; elsewhere the grid scrolls underneath it.
export function Header({ series, route }: { series: Series[]; route: Route }) {
  const current = route.view === 'home' ? '' : route.id
  return (
    <>
    {/* Over the scrolling grid, a fade under the row keeps the name readable; the glass sees it too. */}
    {route.view === 'series' && (
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-30 h-[calc(max(16px,env(safe-area-inset-top))+72px)] bg-linear-to-b from-bg/85 via-bg/40 to-transparent" />
    )}
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 transition-[opacity,visibility] duration-300 ease-out in-[.chrome-hidden]:invisible in-[.chrome-hidden]:opacity-0 motion-reduce:transition-none flex items-center justify-between gap-4 px-[var(--gutter)] pt-[max(16px,env(safe-area-inset-top))]">
      <a
        href="#"
        onClick={(e) => {
          e.preventDefault()
          if (route.view === 'home') document.getElementById('home-scroller')?.scrollTo({ top: 0, behavior: 'smooth' })
          else home(route.id)
        }}
        className="pointer-events-auto -mx-3 flex h-12 items-center rounded-full px-3 text-[clamp(15px,1.9vw,19px)] font-semibold tracking-[0.2em] uppercase [text-shadow:0_1px_12px_rgba(0,0,0,.35)] focus-visible:outline-2 focus-visible:outline-current"
        aria-label="Chung Hanjun — home"
      >
        <span className="decoration-2 underline-offset-[7px] hover:underline">Chung&nbsp;Hanjun</span>
      </a>
      <div className="pointer-events-auto flex items-center gap-2">
        <GlassMenu>
          <GlassMenuTrigger aria-label="Index of series" className="px-4 sm:px-5">
            <HugeiconsIcon icon={Menu01Icon} />
            <span className="hidden sm:inline">Index</span>
          </GlassMenuTrigger>
          <GlassMenuContent align="end" className="w-60">
            <GlassMenuGroup>
              <GlassMenuLabel>Series</GlassMenuLabel>
              <GlassMenuRadioGroup value={current} onValueChange={(id) => go({ view: 'series', id })}>
                {series.map((s) => (
                  <GlassMenuRadioItem key={s.id} value={s.id}>
                    <span className="flex-1">{s.name}</span>
                    <span className="text-[13px] tabular-nums opacity-55">{s.year}</span>
                  </GlassMenuRadioItem>
                ))}
              </GlassMenuRadioGroup>
            </GlassMenuGroup>
          </GlassMenuContent>
        </GlassMenu>
        <GlassButton asChild size="lg" tint={TINT.chrome} aria-label="Instagram" className="w-12 !px-0">
          <a href={IG_URL} target="_blank" rel="noopener noreferrer">
            <HugeiconsIcon icon={InstagramIcon} />
          </a>
        </GlassButton>
      </div>
    </header>
    </>
  )
}
