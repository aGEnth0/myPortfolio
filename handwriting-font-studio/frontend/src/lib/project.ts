import type { ScanResponse } from '../api/client'
import type { Category, GlyphEntry } from '../types/catalog'
import type { FontProject, GlyphRecord, ScanRecord, TemplateManifest } from '../types/project'
import { deleteImage, getImage, putImage, putProject } from './db'
import { blobToDataUrl, dataUrlToBlob } from './files'

export function createProject(name: string, charsetIds: string[]): FontProject {
  const now = Date.now()
  return {
    schemaVersion: 1,
    id: crypto.randomUUID(),
    name: name.trim() || '이름 없는 프로젝트',
    createdAt: now,
    updatedAt: now,
    charsetIds,
    glyphs: {},
    composedGlyphs: {},
    templates: [],
    scans: [],
  }
}

export function recordFromEntry(entry: GlyphEntry): GlyphRecord {
  return {
    glyphId: entry.glyphId,
    character: entry.character,
    unicode: entry.unicode,
    glyphName: entry.glyphName,
    encoded: entry.encoded,
    category: entry.category,
    position: entry.position,
    variant: entry.variant,
    charsetId: entry.charsetId,
    origin: 'handwritten',
    collectionStatus: 'pending',
    sourceImage: null,
    processedImage: null,
    inkRatio: null,
    sourceRef: null,
    updatedAt: Date.now(),
  }
}

/**
 * Make sure every glyph of the chosen sets has a record. Records of sets the user later
 * deselects are kept, so their handwriting is not lost; statistics only count the chosen sets.
 */
export function withRecords(project: FontProject, entries: GlyphEntry[]): FontProject {
  const missing = entries.filter((e) => !project.glyphs[e.glyphId])
  if (!missing.length) return project
  const glyphs = { ...project.glyphs }
  for (const e of missing) glyphs[e.glyphId] = recordFromEntry(e)
  return { ...project, glyphs }
}

export function touch(project: FontProject): FontProject {
  return { ...project, updatedAt: Date.now() }
}

export function addTemplate(project: FontProject, manifest: TemplateManifest): FontProject {
  return { ...project, templates: [...project.templates, manifest] }
}

export interface ScanApplyResult {
  project: FontProject
  filled: number
  empty: number
  unknown: number
}

/**
 * Store the crops of a scanned page. A box with handwriting becomes the glyph's sourceImage
 * (replacing an earlier one); an empty box leaves the glyph as it was.
 */
export async function applyScan(
  project: FontProject,
  scan: ScanResponse,
  fileName: string,
  entriesById: Record<string, GlyphEntry>,
): Promise<ScanApplyResult> {
  const glyphs = { ...project.glyphs }
  let filled = 0
  let empty = 0
  let unknown = 0
  for (const g of scan.glyphs) {
    if (g.empty) {
      empty++
      continue
    }
    const entry = entriesById[g.glyphId]
    const current = glyphs[g.glyphId] ?? (entry ? recordFromEntry(entry) : undefined)
    if (!current) {
      unknown++
      continue
    }
    const imageId = await putImage(project.id, dataUrlToBlob(g.imageDataUrl))
    if (current.sourceImage) await deleteImage(current.sourceImage)
    if (current.processedImage) await deleteImage(current.processedImage)
    glyphs[g.glyphId] = {
      ...current,
      collectionStatus: 'collected',
      sourceImage: imageId,
      processedImage: null,
      inkRatio: g.inkRatio,
      sourceRef: { templateId: scan.templateId, page: scan.page },
      updatedAt: Date.now(),
    }
    filled++
  }
  const record: ScanRecord = {
    id: crypto.randomUUID(),
    templateId: scan.templateId,
    page: scan.page,
    fileName,
    uploadedAt: Date.now(),
    filledCount: filled,
    emptyCount: empty,
  }
  return { project: { ...project, glyphs, scans: [...project.scans, record] }, filled, empty, unknown }
}

export interface CategoryProgress {
  key: string
  label: string
  total: number
  collected: number
}

export interface CollectionStats {
  total: number
  collected: number
  missing: number
  byCategory: CategoryProgress[]
  byCharset: CategoryProgress[]
}

const POSITION_LABEL: Record<string, string> = { choseong: '초성', jungseong: '중성', jongseong: '종성' }

/** Counts over the glyphs of the chosen sets (`entries`), using the project's records for status. */
export function collectionStats(
  project: FontProject,
  entries: GlyphEntry[],
  categoryLabels: Partial<Record<Category, string>>,
  charsetNames: Record<string, string>,
): CollectionStats {
  const byCategory = new Map<string, CategoryProgress>()
  const byCharset = new Map<string, CategoryProgress>()
  let collected = 0
  const bump = (map: Map<string, CategoryProgress>, key: string, label: string, done: boolean) => {
    const p = map.get(key) ?? { key, label, total: 0, collected: 0 }
    p.total++
    if (done) p.collected++
    map.set(key, p)
  }
  for (const e of entries) {
    const done = isCollected(project.glyphs[e.glyphId])
    if (done) collected++
    const catKey = e.category === 'hangul-jamo' ? `${e.category}:${e.position}` : e.category
    const catLabel =
      e.category === 'hangul-jamo'
        ? `${categoryLabels[e.category] ?? e.category} · ${POSITION_LABEL[e.position] ?? e.position}`
        : (categoryLabels[e.category] ?? e.category)
    bump(byCategory, catKey, catLabel, done)
    bump(byCharset, e.charsetId, charsetNames[e.charsetId] ?? e.charsetId, done)
  }
  return {
    total: entries.length,
    collected,
    missing: entries.length - collected,
    byCategory: [...byCategory.values()],
    byCharset: [...byCharset.values()],
  }
}

/** Records of the sets the project currently collects (records of deselected sets are kept but not counted). */
export function activeRecords(project: FontProject): GlyphRecord[] {
  const chosen = new Set(project.charsetIds)
  return Object.values(project.glyphs).filter((r) => chosen.has(r.charsetId))
}

export function isCollected(record: GlyphRecord | undefined): boolean {
  return !!record && record.collectionStatus !== 'pending'
}

/* ---------- project files (backup / move between browsers) ---------- */

export const PROJECT_FILE_FORMAT = 'hfs-project'

interface ProjectFile {
  format: typeof PROJECT_FILE_FORMAT
  version: 1
  exportedAt: string
  project: FontProject
  images: Record<string, string> // image id -> data URL
}

export async function exportProjectFile(project: FontProject): Promise<Blob> {
  const images: Record<string, string> = {}
  for (const r of Object.values(project.glyphs)) {
    for (const id of [r.sourceImage, r.processedImage]) {
      if (!id) continue
      const blob = await getImage(id)
      if (blob) images[id] = await blobToDataUrl(blob)
    }
  }
  const file: ProjectFile = {
    format: PROJECT_FILE_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    project,
    images,
  }
  return new Blob([JSON.stringify(file)], { type: 'application/json' })
}

/** Read a project file. It always becomes a new project, so importing twice never overwrites. */
export async function importProjectFile(text: string): Promise<FontProject> {
  let file: ProjectFile
  try {
    file = JSON.parse(text)
  } catch {
    throw new Error('JSON 파일이 아닙니다.')
  }
  if (file?.format !== PROJECT_FILE_FORMAT || !file.project?.glyphs) {
    throw new Error('My Handwriting Font Studio 프로젝트 파일이 아닙니다.')
  }
  const id = crypto.randomUUID()
  const remap = new Map<string, string>()
  for (const [oldId, dataUrl] of Object.entries(file.images ?? {})) {
    remap.set(oldId, await putImage(id, dataUrlToBlob(dataUrl)))
  }
  const glyphs: FontProject['glyphs'] = {}
  for (const [k, r] of Object.entries(file.project.glyphs)) {
    glyphs[k] = {
      ...r,
      sourceImage: r.sourceImage ? (remap.get(r.sourceImage) ?? null) : null,
      processedImage: r.processedImage ? (remap.get(r.processedImage) ?? null) : null,
    }
    if (!glyphs[k].sourceImage && glyphs[k].collectionStatus !== 'pending') glyphs[k].collectionStatus = 'pending'
  }
  const project: FontProject = {
    ...file.project,
    id,
    glyphs,
    composedGlyphs: file.project.composedGlyphs ?? {},
    templates: file.project.templates ?? [],
    scans: file.project.scans ?? [],
    updatedAt: Date.now(),
  }
  await putProject(project)
  return project
}
