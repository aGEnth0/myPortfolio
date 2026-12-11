import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft01Icon, ArrowRight01Icon, GridViewIcon, InformationCircleIcon, Share08Icon } from '@hugeicons/core-free-icons'
import { useCallback, useEffect, useRef, useState } from 'react'

import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupText } from '@/components/liquid-glass'
import { GlassPopover, GlassPopoverClose, GlassPopoverContent, GlassPopoverDescription, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { toast } from '@/components/liquid-glass/glass-toast'

import { pad2, type PhotoMeta, type Series } from '@/app/data'
import { replace, up } from '@/app/router'
import { refreshGlass, TINT } from '@/app/glass'

const ROWS: [keyof PhotoMeta, string][] = [
  ['camera', 'Camera'],
  ['focal', 'Focal length'],
  ['aperture', 'Aperture'],
  ['shutter', 'Shutter'],
  ['iso', 'ISO'],
]

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Older browsers and pages without clipboard permission.
    const area = document.createElement('textarea')
    area.value = text
    area.setAttribute('readonly', '')
    area.style.cssText = 'position:fixed;opacity:0;pointer-events:none'
    document.body.appendChild(area)
    area.select()
    const ok = document.execCommand('copy')
    area.remove()
    return ok
  }
}

/** Controls over the photo fade out; once out of sight they cannot be pressed or focused (visibility flips at the end of the fade). */
const FADE = 'transition-[opacity,visibility] duration-300 ease-out motion-reduce:transition-none'
const HIDDEN = 'invisible opacity-0'

const metaLine = (m: PhotoMeta | null) => (m ? [m.camera, m.focal, m.aperture, m.shutter, m.iso].filter(Boolean).join('  ·  ') : '')

// The photograph as large as the screen allows, and one floating 48 px row of glass under it:
// back to the grid, previous / the count / next in one body, the photo's details unfolding out of
// their own button, and share. Arrow keys and a swipe step through; Escape goes back to the grid.
export function Photo({ series, n }: { series: Series; n: number }) {
  const total = series.photos.length
  const i = Math.min(total, Math.max(1, n)) - 1
  const photo = series.photos[i]
  const [ready, setReady] = useState(false)
  const imgRef = useRef<HTMLImageElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  // The glass over the photo is told once the picture behind it has changed and come to rest.
  const refresh = useCallback(() => refreshGlass(stageRef.current), [])
  const later = useRef(0)
  const refreshAfter = useCallback(
    (ms: number) => {
      clearTimeout(later.current)
      later.current = window.setTimeout(refresh, ms)
    },
    [refresh],
  )
  useEffect(() => () => clearTimeout(later.current), [])
  // A photo already in the cache may finish before its load handler is attached.
  useEffect(() => {
    if (imgRef.current?.complete && imgRef.current.naturalWidth) setReady(true)
  }, [photo.url])
  // A fallback for when no fade runs (reduced motion, or a transition the browser skipped).
  useEffect(() => {
    if (ready) refreshAfter(400)
  }, [ready, photo.url, refreshAfter])
  const [infoOpen, setInfoOpen] = useState(false)
  // A tap on the photo hides everything over it (the header, the name, the toolbar) and the next brings it back.
  const [chrome, setChrome] = useState(true)
  useEffect(() => {
    document.documentElement.classList.toggle('chrome-hidden', !chrome)
    // Hidden, the glass drew nothing; back in sight, it looks at the photo again once it has faded in.
    if (chrome) refreshAfter(350)
  }, [chrome, refreshAfter])
  useEffect(() => () => document.documentElement.classList.remove('chrome-hidden'), [])

  const step = useCallback(
    (d: number) => {
      const j = i + d
      if (j < 0 || j >= total) return
      setReady(false)
      replace({ view: 'photo', id: series.id, n: j + 1 })
    },
    [i, total, series.id],
  )
  const back = useCallback(() => up({ view: 'series', id: series.id }), [series.id])

  // Keyboard.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || infoOpen) return
      // The keyboard needs the controls: Tab shows them again.
      if (e.key === 'Tab') return setChrome(true)
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      // Inside the toolbar the arrow keys move between its buttons; Escape still goes back.
      const inToolbar = !!t?.closest('[role="toolbar"]')
      if (e.key === 'ArrowLeft' && !inToolbar) step(-1)
      else if (e.key === 'ArrowRight' && !inToolbar) step(1)
      else if (e.key === 'Escape') back()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [step, back, infoOpen])

  // Neighbours load ahead, so stepping is instant.
  useEffect(() => {
    ;[i - 1, i + 1].forEach((j) => {
      if (j >= 0 && j < total) new Image().src = series.photos[j].url
    })
  }, [i, total, series.photos])

  // Swipe.
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const tappedAt = useRef(0)

  const share = async () => {
    const url = location.href
    const coarse = matchMedia('(pointer: coarse)').matches
    if (coarse && navigator.share) {
      try {
        await navigator.share({ title: photo.label, url })
        return
      } catch {
        /* cancelled: nothing to say */
        return
      }
    }
    if (await copy(url)) {
      toast.success('Link copied', { description: photo.label })
    } else {
      toast.error('Could not copy the link', { description: url })
    }
  }

  const m = photo.meta
  return (
    <main className="animate-page-in fixed inset-0 flex flex-col">
      <div
        ref={stageRef}
        className="relative flex min-h-0 flex-1 cursor-pointer touch-pan-y items-center justify-center"
        onTouchStart={(e) => {
          const p = e.touches[0]
          touch.current = { x: p.clientX, y: p.clientY, t: Date.now() }
        }}
        onTouchEnd={(e) => {
          const s = touch.current
          touch.current = null
          if (!s) return
          const p = e.changedTouches[0]
          const dx = p.clientX - s.x
          const dy = p.clientY - s.y
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4 && Date.now() - s.t < 700) step(dx < 0 ? 1 : -1)
          // A tap is read here, not from the click: browsers drop the click of a tap that follows a swipe.
          else if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && Date.now() - s.t < 500) {
            tappedAt.current = Date.now()
            setChrome((v) => !v)
          }
        }}
        onClick={() => {
          // The mouse; the click a tap sends after its touch was already handled above.
          if (Date.now() - tappedAt.current > 800) setChrome((v) => !v)
        }}
      >
        <img
          key={photo.url}
          ref={imgRef}
          src={photo.url}
          alt={photo.label}
          draggable={false}
          onLoad={() => setReady(true)}
          // The new photo has faded in: the glass over it takes it in. (Without the fade, a moment after it shows.)
          onTransitionEnd={(e) => e.propertyName === 'opacity' && ready && refresh()}
          className={`block max-h-full max-w-full object-contain select-none transition-opacity duration-300 motion-reduce:transition-none ${ready ? 'opacity-100' : 'opacity-0'}`}
        />
      </div>

      {/* Over the photo: soft shades at the top and bottom keep the header, the name and the toolbar
          readable on a bright sky. They are plain gradients, so the glass sees them too. All of it
          fades out together on a tap. */}
      <div aria-hidden className={`pointer-events-none fixed inset-x-0 top-0 h-32 bg-linear-to-b from-black/45 to-transparent ${FADE} ${chrome ? '' : HIDDEN}`} />
      <div aria-hidden className={`pointer-events-none fixed inset-x-0 bottom-0 h-44 bg-linear-to-t from-black/55 to-transparent ${FADE} ${chrome ? '' : HIDDEN}`} />

      <div className={`pointer-events-none fixed inset-x-0 bottom-[calc(max(20px,env(safe-area-inset-bottom)+12px)+48px+12px)] flex justify-center px-[var(--gutter)] ${FADE} ${chrome ? '' : HIDDEN}`}>
        <p className="truncate text-center text-[12px] tracking-[0.06em] text-white/70 [text-shadow:0_1px_8px_rgba(0,0,0,.6)]">
          <span className="font-medium text-white">{series.title}</span>
          <span className="hidden md:inline">{metaLine(m) && <>{'  —  '}{metaLine(m)}</>}</span>
        </p>
      </div>

      <div className={`fixed inset-x-0 bottom-[max(20px,calc(env(safe-area-inset-bottom)+12px))] z-30 flex justify-center px-3 ${FADE} ${chrome ? '' : HIDDEN}`}>
        <div className="flex items-center gap-2">
          <GlassButtonGroup aria-label="Photo" size="lg">
            <GlassButtonGroup material="clear" tint={TINT.chrome}>
              <GlassButtonGroupItem reveal="All photos" onClick={back}>
                <HugeiconsIcon icon={GridViewIcon} />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
            <GlassButtonGroup material="clear" tint={TINT.chrome}>
              <GlassButtonGroupItem aria-label="Previous photo" disabled={i === 0} onClick={() => step(-1)} className="px-0">
                <HugeiconsIcon icon={ArrowLeft01Icon} />
              </GlassButtonGroupItem>
              <GlassButtonGroupText className="min-w-[4.5rem] justify-center tabular-nums" aria-live="polite">
                {pad2(i + 1)}
                <span className="opacity-45">/ {pad2(total)}</span>
              </GlassButtonGroupText>
              <GlassButtonGroupItem aria-label="Next photo" disabled={i === total - 1} onClick={() => step(1)} className="px-0">
                <HugeiconsIcon icon={ArrowRight01Icon} />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
            <GlassButtonGroup material="clear" tint={TINT.chrome}>
              <GlassButtonGroupItem aria-label="Share" onClick={share} className="px-0">
                <HugeiconsIcon icon={Share08Icon} />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          </GlassButtonGroup>

          <GlassPopover
            open={infoOpen}
            onOpenChange={(open) => {
              setInfoOpen(open)
              // Folded back into its button, the glass reads the photo again instead of the surface it just was.
              if (!open) refreshAfter(700)
            }}
            from="top"
          >
            <GlassPopoverTrigger aria-label="Photo details" className="w-12 px-0">
              <HugeiconsIcon icon={InformationCircleIcon} />
            </GlassPopoverTrigger>
            <GlassPopoverContent over="edge" side="top" align="end">
              <GlassPopoverTitle>{photo.label}</GlassPopoverTitle>
              <GlassPopoverDescription>{m ? 'How it was taken.' : 'No camera data for this photograph.'}</GlassPopoverDescription>
              {m && (
                <dl className="mt-1 mb-3">
                  {ROWS.filter(([k]) => m[k]).map(([k, label]) => (
                    <div key={k} className="flex items-baseline justify-between gap-4 border-t border-current/12 py-2.5">
                      <dt className="text-[13px] opacity-60">{label}</dt>
                      <dd className="text-[14px] font-medium tabular-nums">{k === 'iso' ? m[k]!.replace(/^ISO\s*/i, '') : m[k]}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <GlassPopoverClose variant="solid" className="w-full">
                Done
              </GlassPopoverClose>
            </GlassPopoverContent>
          </GlassPopover>
        </div>
      </div>
    </main>
  )
}
