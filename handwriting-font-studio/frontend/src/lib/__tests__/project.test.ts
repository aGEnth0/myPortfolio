import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { ScanResponse } from '../../api/client'
import type { GlyphEntry } from '../../types/catalog'
import { deleteProject, getImage, getProject, listProjects, putProject } from '../db'
import { activeRecords, applyScan, collectionStats, createProject, exportProjectFile, importProjectFile, withRecords } from '../project'

function entry(glyphId: string, character: string, category: GlyphEntry['category'], charsetId: string, extra: Partial<GlyphEntry> = {}): GlyphEntry {
  const unicode = character.codePointAt(0)!
  return {
    glyphId,
    character,
    unicode,
    unicodeHex: `U+${unicode.toString(16).toUpperCase().padStart(4, '0')}`,
    glyphName: `uni${unicode.toString(16).toUpperCase()}`,
    encoded: true,
    category,
    position: 'none',
    charsetId,
    variant: null,
    variantLabel: null,
    example: null,
    region: null,
    guide: 'box',
    ...extra,
  }
}

const ENTRIES = [
  entry('LAT-0041', 'A', 'latin', 'latin-upper'),
  entry('LAT-0042', 'B', 'latin', 'latin-upper'),
  entry('CHO-1100', 'ㄱ', 'hangul-jamo', 'hangul-choseong', { unicode: 0x1100, position: 'choseong' }),
]
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

function scan(templateId: string, filled: string[], empty: string[]): ScanResponse {
  return {
    templateId,
    page: 1,
    qrFound: true,
    rotated: false,
    glyphs: [
      ...filled.map((glyphId) => ({ glyphId, inkRatio: 0.05, empty: false, imageDataUrl: PNG })),
      ...empty.map((glyphId) => ({ glyphId, inkRatio: 0, empty: true, imageDataUrl: PNG })),
    ],
  }
}

describe('project data', () => {
  it('creates a record per glyph and keeps existing ones', () => {
    const p = withRecords(createProject('t', ['latin-upper']), ENTRIES)
    expect(Object.keys(p.glyphs)).toEqual(['LAT-0041', 'LAT-0042', 'CHO-1100'])
    expect(p.glyphs['CHO-1100']).toMatchObject({ unicode: 0x1100, position: 'choseong', collectionStatus: 'pending', sourceImage: null, processedImage: null, origin: 'handwritten' })
    expect(withRecords(p, ENTRIES)).toBe(p)
    expect(activeRecords(p).map((r) => r.glyphId)).toEqual(['LAT-0041', 'LAT-0042'])
  })

  it('stores scanned crops and counts progress by category', async () => {
    let p = withRecords(createProject('t', ['latin-upper', 'hangul-choseong']), ENTRIES)
    await putProject(p)
    const r = await applyScan(p, scan('tpl1', ['LAT-0041', 'CHO-1100'], ['LAT-0042']), 'a.jpg', Object.fromEntries(ENTRIES.map((e) => [e.glyphId, e])))
    p = r.project
    expect([r.filled, r.empty, r.unknown]).toEqual([2, 1, 0])
    expect(p.glyphs['LAT-0041'].collectionStatus).toBe('collected')
    expect(p.glyphs['LAT-0042'].collectionStatus).toBe('pending')
    expect(await getImage(p.glyphs['LAT-0041'].sourceImage!)).toBeInstanceOf(Blob)
    expect(p.glyphs['LAT-0041'].sourceRef).toEqual({ templateId: 'tpl1', page: 1 })

    const stats = collectionStats(p, ENTRIES, { latin: '영어', 'hangul-jamo': '한글 자모' }, {})
    expect([stats.total, stats.collected, stats.missing]).toEqual([3, 2, 1])
    expect(stats.byCategory).toEqual([
      { key: 'latin', label: '영어', total: 2, collected: 1 },
      { key: 'hangul-jamo:choseong', label: '한글 자모 · 초성', total: 1, collected: 1 },
    ])

    // A second scan of the same box replaces the image and removes the old blob.
    const old = p.glyphs['LAT-0041'].sourceImage!
    p = (await applyScan(p, scan('tpl1', ['LAT-0041'], []), 'b.jpg', {})).project
    expect(p.glyphs['LAT-0041'].sourceImage).not.toBe(old)
    expect(await getImage(old)).toBeUndefined()
    expect(p.scans).toHaveLength(2)
  })

  it('exports and imports a project with its images, as a new project', async () => {
    let p = withRecords(createProject('backup', []), ENTRIES)
    p = (await applyScan(p, scan('tpl', ['LAT-0042'], []), 'a.jpg', {})).project
    await putProject(p)
    const blob = await exportProjectFile(p)
    const imported = await importProjectFile(await blob.text())
    expect(imported.id).not.toBe(p.id)
    expect(imported.name).toBe('backup')
    const img = imported.glyphs['LAT-0042'].sourceImage!
    expect(img).not.toBe(p.glyphs['LAT-0042'].sourceImage)
    expect((await getImage(img))?.size).toBeGreaterThan(0)
    expect(await getProject(imported.id)).toBeTruthy()
    await expect(importProjectFile('{"hello":1}')).rejects.toThrow()
  })

  it('deleting a project deletes its images', async () => {
    let p = withRecords(createProject('gone', []), ENTRIES)
    p = (await applyScan(p, scan('tpl', ['LAT-0041'], []), 'a.jpg', {})).project
    await putProject(p)
    const img = p.glyphs['LAT-0041'].sourceImage!
    await deleteProject(p.id)
    expect(await getProject(p.id)).toBeUndefined()
    expect(await getImage(img)).toBeUndefined()
    expect((await listProjects()).some((x) => x.id === p.id)).toBe(false)
  })
})
