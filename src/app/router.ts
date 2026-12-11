import { useEffect, useState } from 'react'

// Hash routes, as before, so old links keep working and the site runs on any static host:
//   #            home        #austria26     home, scrolled to that series
//   #s/<id>      a series    #s/<id>/<n>    photo n (1-based) of a series
export type Route = { view: 'home'; id: string } | { view: 'series'; id: string } | { view: 'photo'; id: string; n: number }

export function parse(hash = location.hash): Route {
  let h = ''
  try {
    h = decodeURIComponent(hash.replace(/^#/, ''))
  } catch {
    /* keep empty */
  }
  const m = /^s\/([^/]+)(?:\/(\d+))?$/.exec(h)
  if (m) return m[2] ? { view: 'photo', id: m[1], n: parseInt(m[2], 10) } : { view: 'series', id: m[1] }
  return { view: 'home', id: h }
}

export function href(r: Route): string {
  if (r.view === 'series') return `#s/${encodeURIComponent(r.id)}`
  if (r.view === 'photo') return `#s/${encodeURIComponent(r.id)}/${r.n}`
  return r.id ? `#${encodeURIComponent(r.id)}` : '#'
}

/** Push a new entry. */
export function go(r: Route) {
  const next = href(r)
  if (location.hash === next || (next === '#' && !location.hash)) return
  const depth = ((history.state as { d?: number } | null)?.d ?? 0) + 1
  history.pushState({ d: depth }, '', next === '#' ? location.pathname + location.search : next)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Change the current entry without adding one (stepping through photos, scrolling the home page). */
export function replace(r: Route, notify = true) {
  const next = href(r)
  history.replaceState(history.state, '', next === '#' ? location.pathname + location.search : next)
  if (notify) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => setRoute(parse())
    window.addEventListener('hashchange', on)
    window.addEventListener('popstate', on)
    return () => {
      window.removeEventListener('hashchange', on)
      window.removeEventListener('popstate', on)
    }
  }, [])
  return route
}

/** Back to the page this one was opened from, or straight to `parent` on a fresh visit (a shared link). */
export function up(parent: Route) {
  if (((history.state as { d?: number } | null)?.d ?? 0) > 0) history.back()
  else replace(parent)
}

/** All the way back to the home page, dropping the pages opened since, so Back does not walk through them again. */
export function home(id = '') {
  const d = (history.state as { d?: number } | null)?.d ?? 0
  if (d > 0) {
    // Land on home, then point it at the series we came from.
    const restore = () => {
      window.removeEventListener('popstate', restore)
      replace({ view: 'home', id })
    }
    window.addEventListener('popstate', restore)
    history.go(-d)
  } else replace({ view: 'home', id })
}
