import type { Category, JamoPosition } from './catalog'

/**
 * pending   – not written yet (or the scanned box was empty)
 * collected – a scan supplied the raw handwriting (sourceImage)
 * processed – cleaned-up glyph image exists (processedImage), produced by a later stage
 */
export type CollectionStatus = 'pending' | 'collected' | 'processed'

/** A glyph written by hand: jamo forms, directly written syllables, Latin, digits and symbols. */
export interface GlyphRecord {
  glyphId: string
  character: string
  unicode: number
  glyphName: string
  encoded: boolean
  category: Category
  position: JamoPosition
  variant: string | null
  /** Character set the glyph belongs to (see GET /api/charsets). */
  charsetId: string
  origin: 'handwritten'
  collectionStatus: CollectionStatus
  /** Id of a blob in the IndexedDB `images` store, or null. */
  sourceImage: string | null
  processedImage: string | null
  inkRatio: number | null
  /** Template and page the source image came from. */
  sourceRef: { templateId: string; page: number } | null
  updatedAt: number
}

/**
 * A syllable assembled from jamo forms by the composer (a later stage). Kept apart from
 * GlyphRecord so a directly written syllable is never confused with, or overwritten by, a
 * composed one: the font build prefers `glyphs` and falls back to `composedGlyphs`.
 */
export interface ComposedGlyphRecord {
  glyphId: string
  character: string
  unicode: number
  origin: 'composed'
  components: string[]
  processedImage: string | null
  updatedAt: number
}

export interface TemplateCell {
  index: number
  slot: number
  glyphId: string
  unicode: number
  character: string
  box: { xMm: number; yMm: number; wMm: number; hMm: number }
}

export interface TemplateManifest {
  schemaVersion: number
  layoutVersion: number
  templateId: string
  createdAt: string
  projectName: string
  charsetIds: string[]
  glyphCount: number
  pageCount: number
  page: {
    widthMm: number
    heightMm: number
    fiducialSizeMm: number
    fiducials: Record<'TL' | 'TR' | 'BR' | 'BL', { xMm: number; yMm: number }>
  }
  pages: { page: number; cells: TemplateCell[] }[]
}

export interface ScanRecord {
  id: string
  templateId: string
  page: number
  fileName: string
  uploadedAt: number
  filledCount: number
  emptyCount: number
}

export interface FontProject {
  schemaVersion: 1
  id: string
  name: string
  createdAt: number
  updatedAt: number
  charsetIds: string[]
  glyphs: Record<string, GlyphRecord>
  composedGlyphs: Record<string, ComposedGlyphRecord>
  templates: TemplateManifest[]
  scans: ScanRecord[]
}
