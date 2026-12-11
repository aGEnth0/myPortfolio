// Reads window.PORTFOLIO_SERIES (content/series.js) into the shape the app uses.
// The file format is unchanged from the previous site, so series.js needs no edits.

export type PhotoMeta = { camera?: string; focal?: string; aperture?: string; shutter?: string; iso?: string }
export type Photo = { url: string; label: string; meta: PhotoMeta | null }
export type Series = { id: string; name: string; year: string; title: string; heroUrl: string; photos: Photo[] }

type RawFile = string | { file?: string; meta?: PhotoMeta }
type RawSeries = { id?: string; title?: string; year?: string; show?: boolean; cover?: RawFile; hero?: RawFile; photos?: RawFile[] }

declare global {
  interface Window {
    PORTFOLIO_SERIES?: RawSeries[]
  }
}

const warn = (msg: string) => console.warn('[포트폴리오] ' + msg)

export function loadSeries(raw: unknown = window.PORTFOLIO_SERIES): Series[] {
  if (!Array.isArray(raw)) {
    console.error('[포트폴리오] content/series.js 를 불러오지 못했습니다. 파일 위치와 문법(쉼표, 따옴표, 괄호)을 확인하세요.')
    return []
  }
  const seen = new Set<string>()
  const out: Series[] = []
  ;(raw as RawSeries[]).forEach((s, i) => {
    if (!s || typeof s !== 'object' || !s.id) return warn(`series.js 의 ${i + 1}번째 항목에 id 가 없어 건너뜁니다.`)
    const id = String(s.id)
    if (seen.has(id)) return warn(`id "${id}" 가 중복되어 두 번째 항목을 건너뜁니다.`)
    seen.add(id)
    if (s.show === false) return
    const urlOf = (f: string) => (/^(https?:)?\/\//.test(f) || f.startsWith('data:') || f.includes('/') ? f : `photos/${id}/${f}`)
    const fileOf = (v?: RawFile) => (v && typeof v === 'object' ? v.file : v)
    const name = s.title || id
    const year = s.year || ''
    const title = year ? `${name} ${year}` : name
    const photos: Photo[] = []
    ;(Array.isArray(s.photos) ? s.photos : []).forEach((p, n) => {
      const o = p && typeof p === 'object' ? p : { file: p }
      if (!o.file) return warn(`"${id}" 시리즈의 ${n + 1}번째 사진에 file 이 없습니다.`)
      photos.push({ url: urlOf(String(o.file)), label: `${title} — ${n + 1}`, meta: o.meta && typeof o.meta === 'object' ? o.meta : null })
    })
    const hero = fileOf(s.hero) || fileOf(s.cover)
    if (!hero) warn(`"${id}" 시리즈에 hero/cover(대표 사진)가 없어 메인 화면에 표시되지 않습니다.`)
    out.push({ id, name, year, title, heroUrl: hero ? urlOf(String(hero)) : '', photos })
  })
  return out
}

export const pad2 = (n: number) => String(n).padStart(2, '0')

/** Shared camera of a series, when every photo with data was taken on one body. */
export function cameraOf(series: Series): string[] {
  const set = new Set(series.photos.map((p) => p.meta?.camera).filter(Boolean) as string[])
  return [...set]
}
