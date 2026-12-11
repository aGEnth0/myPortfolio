import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft02Icon, ArrowRight02Icon, LayoutGridIcon, SquareIcon } from '@hugeicons/core-free-icons'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { GlassButton, GlassTabs } from '@/components/liquid-glass'

import { cameraOf, type Series as SeriesT } from '@/app/data'
import { go, home, href } from '@/app/router'
import { TINT } from '@/app/glass'

type Layout = 'grid' | 'large'

// Aspect ratios learned from loaded images, kept between visits so the grid lays out at once.
const RATIOS_KEY = 'rs_ratios_v2'
const ratios: Record<string, number> = (() => {
  try {
    return JSON.parse(localStorage.getItem(RATIOS_KEY) || '{}') || {}
  } catch {
    return {}
  }
})()
let saveTimer = 0
function remember(url: string, r: number) {
  if (ratios[url] === r) return
  ratios[url] = r
  clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    try {
      localStorage.setItem(RATIOS_KEY, JSON.stringify(ratios))
    } catch {
      /* private mode */
    }
  }, 400)
}

/** Where each series was scrolled to, so coming back from a photo lands on the same row. */
export const seriesScroll = new Map<string, number>()

function useColumns() {
  const get = () => (window.innerWidth >= 1100 ? 3 : window.innerWidth >= 640 ? 2 : 1)
  const [n, setN] = useState(get)
  useEffect(() => {
    const on = () => setN(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return n
}

function Tile({ series, index, layout, onRatio }: { series: SeriesT; index: number; layout: Layout; onRatio: () => void }) {
  const photo = series.photos[index]
  const ref = useRef<HTMLAnchorElement>(null)
  const [shown, setShown] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [bad, setBad] = useState(false)
  const r = ratios[photo.url] ?? 0.8

  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window)) return setShown(true)
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true)
          io.disconnect()
        }
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.02 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [])

  if (bad) return null
  const visible = shown && loaded
  return (
    <a
      ref={ref}
      href={href({ view: 'photo', id: series.id, n: index + 1 })}
      onClick={(e) => {
        if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        seriesScroll.set(series.id, window.scrollY)
        go({ view: 'photo', id: series.id, n: index + 1 })
      }}
      aria-label={photo.label}
      className={`group relative block overflow-hidden bg-placeholder outline-offset-4 focus-visible:outline-2 focus-visible:outline-ink ${
        visible ? 'translate-y-0 opacity-100' : 'translate-y-5 opacity-0'
      } transition-[opacity,translate] duration-700 ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none`}
      style={{ aspectRatio: String(r) }}
    >
      <img
        src={photo.url}
        alt={photo.label}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={(e) => {
          const img = e.currentTarget
          if (img.naturalWidth && img.naturalHeight) {
            const nr = img.naturalWidth / img.naturalHeight
            if (Math.abs(nr - (ratios[photo.url] ?? 0)) > 0.001) {
              remember(photo.url, nr)
              onRatio()
            }
          }
          setLoaded(true)
        }}
        onError={() => {
          console.warn(`[포트폴리오] 이미지를 불러오지 못했습니다: ${photo.url}  → 파일 이름(대소문자 포함)과 폴더 위치를 확인하세요.`)
          setBad(true)
        }}
        className="absolute inset-0 size-full object-cover transition-transform duration-700 ease-out select-none group-hover:scale-[1.015] motion-reduce:transition-none"
      />
      {layout === 'large' && (
        <span className="absolute bottom-3 left-4 text-[12px] font-medium tracking-[0.14em] text-white/80 tabular-nums [text-shadow:0_1px_8px_rgba(0,0,0,.5)]">
          {String(index + 1).padStart(2, '0')}
        </span>
      )}
    </a>
  )
}

export function Series({ series, all }: { series: SeriesT; all: SeriesT[] }) {
  const [layout, setLayout] = useState<Layout>(() => (sessionStorage.getItem('rs_layout') as Layout) || 'grid')
  const cols = useColumns()
  const [, bump] = useState(0)
  const n = layout === 'large' ? 1 : cols

  useEffect(() => {
    try {
      sessionStorage.setItem('rs_layout', layout)
    } catch {
      /* ignore */
    }
  }, [layout])

  // Back from a photo: the row it was opened from. A new series: the top.
  useLayoutEffect(() => {
    // The viewer locked the page; unlock it before scrolling (App's own effect runs later).
    document.documentElement.classList.remove('lock')
    window.scrollTo(0, seriesScroll.get(series.id) ?? 0)
    seriesScroll.delete(series.id)
  }, [series.id])

  // Balanced columns in reading order: each photo goes to the shortest column so far.
  const columns: number[][] = Array.from({ length: n }, () => [])
  const heights = new Array(n).fill(0)
  series.photos.forEach((p, i) => {
    let c = 0
    for (let k = 1; k < n; k++) if (heights[k] < heights[c] - 0.001) c = k
    columns[c].push(i)
    heights[c] += 1 / (ratios[p.url] ?? 0.8) + 0.04
  })

  const idx = all.findIndex((s) => s.id === series.id)
  const next = all.length > 1 ? all[(idx + 1) % all.length] : null
  const cameras = cameraOf(series)

  return (
    <main className="animate-page-in px-[var(--gutter)] pt-[calc(max(16px,env(safe-area-inset-top))+48px+clamp(40px,7vw,88px))] pb-24">
      <div className="mb-[clamp(28px,4vw,48px)]">
        <h1 className="text-[clamp(40px,7vw,88px)] leading-[0.95] font-semibold tracking-[-0.035em]">
          {series.name}
          {series.year && <span className="ml-[0.18em] align-top text-[0.42em] font-medium tracking-[-0.01em] text-muted">{series.year}</span>}
        </h1>
        <p className="mt-3 text-[13px] tracking-[0.04em] text-muted">
          {series.photos.length} photographs{cameras.length > 0 && <> · {cameras.join(', ')}</>}
        </p>

        {/* One 40 px row: the way back on the leading edge, the layout on the trailing one. */}
        <div className="mt-7 flex items-center justify-between gap-4">
          <GlassButton tint={TINT.chrome} icon={<HugeiconsIcon icon={ArrowLeft02Icon} />} iconPosition="start" onClick={() => home(series.id)}>
            All series
          </GlassButton>
          <GlassTabs
            aria-label="Layout"
            value={layout}
            onValueChange={(v) => setLayout(v as Layout)}
            options={[
              { value: 'grid', label: 'Grid', icon: <HugeiconsIcon icon={LayoutGridIcon} /> },
              { value: 'large', label: 'Large', icon: <HugeiconsIcon icon={SquareIcon} /> },
            ]}
          />
        </div>
      </div>

      <div className={`flex items-start gap-[var(--grid-gap)] ${layout === 'large' ? 'mx-auto max-w-[1100px]' : ''}`}>
        {columns.map((list, c) => (
          <div key={c} className="flex min-w-0 flex-1 flex-col gap-[var(--grid-gap)]">
            {list.map((i) => (
              <Tile key={series.photos[i].url} series={series} index={i} layout={layout} onRatio={() => bump((x) => x + 1)} />
            ))}
          </div>
        ))}
      </div>

      {next && next.heroUrl && (
        <a
          href={href({ view: 'series', id: next.id })}
          onClick={(e) => {
            e.preventDefault()
            go({ view: 'series', id: next.id })
          }}
          className="group relative isolate mt-[clamp(56px,8vw,120px)] flex h-[clamp(260px,42vw,520px)] items-end overflow-hidden p-[clamp(20px,3vw,40px)]"
        >
          <img src={next.heroUrl} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover transition-transform duration-1000 ease-out group-hover:scale-[1.02]" />
          <span aria-hidden className="absolute inset-0 -z-10 bg-linear-to-t from-black/70 via-black/20 to-transparent" />
          <span className="flex w-full flex-wrap items-end justify-between gap-4">
            <span>
              <span className="block text-[12px] font-medium tracking-[0.18em] text-white/70 uppercase">Next series</span>
              <span className="mt-1 block text-[clamp(32px,5vw,64px)] leading-none font-semibold tracking-[-0.03em] text-white">{next.title}</span>
            </span>
            <GlassButton asChild size="lg" tint={TINT.overPhoto} icon={<HugeiconsIcon icon={ArrowRight02Icon} />}>
              <span>Open</span>
            </GlassButton>
          </span>
        </a>
      )}
    </main>
  )
}
