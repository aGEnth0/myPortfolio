/** Shapes returned by the backend's /api/charsets endpoints. */

export type Category = 'hangul-jamo' | 'hangul-syllable' | 'latin' | 'digit' | 'symbol'
export type JamoPosition = 'choseong' | 'jungseong' | 'jongseong' | 'none'

export interface CharsetSummary {
  id: string
  name: string
  description: string
  category: Category
  categoryLabel: string
  position: JamoPosition
  order: number
  default: boolean
  count: number
}

export interface CharsetListing {
  categories: Record<Category, string>
  charsets: CharsetSummary[]
}

export interface GlyphEntry {
  glyphId: string
  character: string
  unicode: number
  unicodeHex: string
  glyphName: string
  /** true: the glyph owns its code point. false: a positional jamo form sharing its jamo's code point. */
  encoded: boolean
  category: Category
  position: JamoPosition
  charsetId: string
  variant: string | null
  variantLabel: string | null
  example: string | null
  region: { x: number; y: number; w: number; h: number } | null
  guide: 'box' | 'latin' | 'region'
}
