import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, ArrowRight02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { GlassButton } from '@/components/liquid-glass'

import { pad2, type Series } from '@/app/data'
import { go, replace } from '@/app/router'
import { TINT } from '@/app/glass'

// One series per screen, the cover filling it. The scroll snaps from one to the next; the
// caption, the glass button and the counter stand over the photograph, so the button's clear
// glass bends the picture behind it. The hash follows the series in view, so a reload or a
// Back from a series lands on the same one.
export function Home({ series, startId }: { series: Series[]; startId: string }) {
  const items = series.filter((s) => s.heroUrl)
  const scroller = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(() => Math.max(0, items.findIndex((s) => s.id === startId)))

  // Start on the series in the hash.
  useLayoutEffect(() => {
    const el = scroller.current
    if (el && active > 0) el.scrollTop = active * el.clientHeight
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    let raf = 0
    const onScroll = () => {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / el.clientHeight)))
        setActive((prev) => {
          if (prev !== i) replace({ view: 'home', id: i === 0 ? '' : items[i].id }, false)
          return i
        })
      })
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(raf)
    }
  }, [items])

  const goTo = (i: number) => scroller.current?.scrollTo({ top: i * scroller.current.clientHeight, behavior: 'smooth' })
  const open = (s: Series) => go({ view: 'series', id: s.id })

  if (!items.length) return <p className="p-[var(--gutter)] pt-32 text-muted">No series yet. Add one in content/series.js.</p>

  return (
    <div className="contents">
      <div
        id="home-scroller"
        ref={scroller}
        role="region"
        aria-label="Series"
        tabIndex={-1}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && e.target === e.currentTarget) open(items[active])
        }}
        className="fixed inset-0 h-[100svh] snap-y snap-mandatory overflow-y-auto overscroll-contain outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((s, i) => (
          <section key={s.id} id={s.id} aria-label={s.title} className="relative isolate h-[100svh] snap-start snap-always overflow-hidden">
            <img
              src={s.heroUrl}
              alt=""
              draggable={false}
              loading={i === 0 ? 'eager' : 'lazy'}
              fetchPriority={i === 0 ? 'high' : 'auto'}
              decoding="async"
              onClick={() => open(s)}
              className="absolute inset-0 -z-20 size-full cursor-pointer object-cover select-none"
            />
            {/* Scrims: plain gradients, which the glass sees too, keep the name and the logo readable on a bright sky. */}
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-linear-to-b from-black/45 to-transparent" />
            <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[55%] bg-linear-to-t from-black/70 via-black/25 to-transparent" />

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-[var(--gutter)] pb-[max(28px,calc(env(safe-area-inset-bottom)+20px))]">
              <div className="min-w-0">
                <p className="mb-2 text-[12px] font-medium tracking-[0.18em] text-white/70 tabular-nums">
                  {pad2(i + 1)} <span className="text-white/40">/ {pad2(items.length)}</span>
                  <span className="mx-2 text-white/40">·</span>
                  {s.photos.length} photos
                </p>
                <h2 className="text-[clamp(40px,8vw,104px)] leading-[0.92] font-semibold tracking-[-0.035em] text-white">
                  {s.name}
                  {s.year && <span className="ml-[0.18em] align-top text-[0.42em] font-medium tracking-[-0.01em] text-white/75">{s.year}</span>}
                </h2>
                <div className="mt-6">
                  <GlassButton size="lg" tint={TINT.overPhoto} icon={<HugeiconsIcon icon={ArrowRight02Icon} />} onClick={() => open(s)} aria-label={`View series: ${s.title}`}>
                    View series
                  </GlassButton>
                </div>
              </div>
              {i === 0 && items.length > 1 && (
                <button
                  type="button"
                  onClick={() => goTo(1)}
                  className="hidden shrink-0 flex-col items-center gap-1.5 pb-2 text-[11px] font-medium tracking-[0.16em] text-white/75 uppercase hover:text-white sm:flex"
                >
                  Scroll
                  <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 motion-safe:animate-bounce" />
                </button>
              )}
            </div>
          </section>
        ))}
      </div>

      {/* The index down the right edge: one tick per series, the current one long. */}
      {items.length > 1 && (
        <nav aria-label="Series index" className="fixed top-1/2 right-[max(8px,calc(var(--gutter)/2-12px))] z-30 flex -translate-y-1/2 flex-col">
          {items.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goTo(i)}
              aria-label={s.title}
              aria-current={i === active ? 'true' : undefined}
              className="group flex h-7 w-6 items-center justify-end"
            >
              <span
                className={`block h-[2px] rounded-full bg-white transition-all duration-300 ${i === active ? 'w-6 opacity-100' : 'w-3 opacity-45 group-hover:w-4 group-hover:opacity-80'}`}
              />
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
