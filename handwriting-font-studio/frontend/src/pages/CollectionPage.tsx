import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { ScanResponse } from '../api/client'
import { CharsetPicker } from '../components/CharsetPicker'
import { GlyphGrid } from '../components/GlyphGrid'
import { ScanUploader } from '../components/ScanUploader'
import { TemplatePanel } from '../components/TemplatePanel'
import { Button, Card, Loading, Notice, ProgressBar, Stat } from '../components/ui'
import { loadGlyphs, useCharsets, useGlyphEntries } from '../hooks/useCatalog'
import { useProject } from '../hooks/useProject'
import { addTemplate, applyScan, collectionStats, withRecords } from '../lib/project'
import type { FontProject, TemplateManifest } from '../types/project'

export function CollectionPage() {
  const { projectId } = useParams()
  const { project, save, error: saveError } = useProject(projectId)
  const charsets = useCharsets()
  const entries = useGlyphEntries(project?.charsetIds ?? [])
  const [renaming, setRenaming] = useState(false)
  const latest = useRef<FontProject | null>(null)
  latest.current = project ?? null

  // Every glyph of the chosen sets gets a record as soon as its entries are known.
  useEffect(() => {
    if (!project || !entries.data) return
    const next = withRecords(project, entries.data)
    if (next !== project) save(next)
  }, [project, entries.data, save])

  const categoryLabels = charsets.data?.categories ?? {}
  const charsetNames = useMemo(() => Object.fromEntries((charsets.data?.charsets ?? []).map((c) => [c.id, c.name])), [charsets.data])
  const stats = useMemo(
    () => (project && entries.data ? collectionStats(project, entries.data, categoryLabels, charsetNames) : null),
    [project, entries.data, categoryLabels, charsetNames],
  )

  if (project === undefined) return <Loading />
  if (project === null)
    return (
      <Notice tone="error">
        프로젝트를 찾을 수 없습니다. <Link to="/" className="underline">대시보드로</Link>
      </Notice>
    )

  async function onTemplate(manifest: TemplateManifest) {
    await save(addTemplate(latest.current!, manifest))
  }

  async function onScanned(file: File, scan: ScanResponse) {
    const manifest = latest.current!.templates.find((t) => t.templateId === scan.templateId)
    const list = await loadGlyphs(manifest?.charsetIds ?? [])
    const byId = Object.fromEntries(list.map((g) => [g.glyphId, g]))
    const r = await applyScan(latest.current!, scan, file.name, byId)
    const saved = await save(r.project)
    latest.current = saved
    return { fileName: file.name, page: scan.page, templateId: scan.templateId, filled: r.filled, empty: r.empty }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-stone-500">문자 수집</p>
          {renaming ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                const name = String(new FormData(e.currentTarget).get('name') ?? '').trim()
                if (name) await save({ ...project, name })
                setRenaming(false)
              }}
              className="mt-1 flex gap-2"
            >
              <input name="name" defaultValue={project.name} maxLength={80} autoFocus className="rounded-lg border border-stone-300 px-3 py-1.5 text-lg" aria-label="프로젝트 이름" />
              <Button type="submit" variant="primary">
                저장
              </Button>
              <Button onClick={() => setRenaming(false)}>취소</Button>
            </form>
          ) : (
            <h1 className="text-2xl font-bold tracking-tight">
              {project.name}{' '}
              <button type="button" onClick={() => setRenaming(true)} className="align-middle text-sm font-normal text-accent hover:underline">
                이름 바꾸기
              </button>
            </h1>
          )}
        </div>
      </div>

      {saveError && <Notice tone="error">{saveError}</Notice>}
      {charsets.error && <Notice tone="error">문자 목록을 불러오지 못했습니다: {charsets.error.message}</Notice>}

      <Card title="수집 진행률">
        {!stats && !entries.error && <Loading />}
        {entries.error && <Notice tone="error">{entries.error.message}</Notice>}
        {stats && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="전체 문자" value={stats.total} />
              <Stat label="수집 완료" value={stats.collected} tone="good" />
              <Stat label="미수집" value={stats.missing} tone={stats.missing ? 'warn' : 'good'} />
              <Stat label="진행률" value={`${stats.total ? Math.round((stats.collected / stats.total) * 100) : 0}%`} />
            </div>
            <div className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {stats.byCategory.map((c) => (
                <div key={c.key}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{c.label}</span>
                    <span className="tabular-nums text-stone-500">
                      {c.collected} / {c.total}
                    </span>
                  </div>
                  <ProgressBar value={c.collected} total={c.total} />
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card title="문자 범위">
        {charsets.loading && <Loading />}
        {charsets.data && (
          <CharsetPicker listing={charsets.data} selected={project.charsetIds} onChange={(ids) => save({ ...project, charsetIds: ids })} />
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="1. 템플릿 인쇄">
          <TemplatePanel project={project} glyphTotal={stats?.total ?? 0} onCreated={onTemplate} />
        </Card>
        <Card title="2. 작성한 템플릿 업로드">
          <ScanUploader project={project} onScanned={onScanned} />
        </Card>
      </div>

      <Card title="문자별 수집 상태">
        {entries.data ? <GlyphGrid entries={entries.data} records={project.glyphs} categoryLabels={categoryLabels} /> : <Loading />}
      </Card>
    </div>
  )
}
