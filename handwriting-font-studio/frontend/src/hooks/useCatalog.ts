import { api } from '../api/client'
import type { CharsetListing, GlyphEntry } from '../types/catalog'
import { useAsync } from './useAsync'

let listing: Promise<CharsetListing> | null = null
const glyphCache = new Map<string, Promise<GlyphEntry[]>>()

export function loadCharsetListing() {
  listing ??= api.charsets().catch((e) => {
    listing = null
    throw e
  })
  return listing
}

/** Glyph entries for several sets, fetched once per set and kept for the session. */
export async function loadGlyphs(ids: string[]): Promise<GlyphEntry[]> {
  const missing = ids.filter((id) => !glyphCache.has(id))
  if (missing.length) {
    const all = api.glyphs(missing).then((r) => r.glyphs)
    for (const id of missing) {
      const p = all.then((gs) => gs.filter((g) => g.charsetId === id))
      p.catch(() => glyphCache.delete(id))
      glyphCache.set(id, p)
    }
  }
  const lists = await Promise.all(ids.map((id) => glyphCache.get(id)!))
  return lists.flat()
}

export function useCharsets() {
  return useAsync(loadCharsetListing, [])
}

export function useGlyphEntries(ids: string[]) {
  const key = [...ids].sort().join(',')
  return useAsync(async () => {
    if (!ids.length) return []
    const [l, glyphs] = await Promise.all([loadCharsetListing(), loadGlyphs(ids)])
    // Catalogue order, independent of the order the sets were picked in.
    const order = new Map(l.charsets.map((c, i) => [c.id, i]))
    return glyphs.sort((a, b) => (order.get(a.charsetId) ?? 0) - (order.get(b.charsetId) ?? 0))
  }, [key])
}
