import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, Loading, Notice, ProgressBar } from '../components/ui'
import { useAsync } from '../hooks/useAsync'
import { loadCharsetListing, useCharsets } from '../hooks/useCatalog'
import { deleteProject, listProjects, putProject } from '../lib/db'
import { downloadBlob } from '../lib/files'
import { activeRecords, createProject, exportProjectFile, importProjectFile, isCollected } from '../lib/project'
import type { FontProject } from '../types/project'

const dateFmt = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })

export function DashboardPage() {
  const navigate = useNavigate()
  const projects = useAsync(listProjects, [])
  const charsets = useCharsets()
  const [name, setName] = useState('')
  const [message, setMessage] = useState<{ tone: 'error' | 'success'; text: string }>()
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      // Start with the sets marked as default; if the API is down, the collection screen lets the user pick later.
      const listing = await loadCharsetListing().catch(() => null)
      const defaults = listing?.charsets.filter((c) => c.default).map((c) => c.id) ?? []
      const project = createProject(name, defaults)
      await putProject(project)
      navigate(`/projects/${project.id}/collect`)
    } catch (err) {
      setMessage({ tone: 'error', text: `프로젝트를 만들지 못했습니다: ${String(err)}` })
    } finally {
      setBusy(false)
    }
  }

  async function onImport(file: File) {
    setBusy(true)
    try {
      const project = await importProjectFile(await file.text())
      setMessage({ tone: 'success', text: `“${project.name}” 프로젝트를 불러왔습니다.` })
      projects.reload()
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : String(err) })
    } finally {
      setBusy(false)
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function onExport(p: FontProject) {
    const blob = await exportProjectFile(p)
    downloadBlob(blob, `${p.name.replace(/[\\/:*?"<>|]+/g, '_')}.hfs.json`)
  }

  async function onDelete(p: FontProject) {
    if (!window.confirm(`“${p.name}” 프로젝트와 수집한 글자 이미지를 모두 삭제할까요? 되돌릴 수 없습니다.`)) return
    await deleteProject(p.id)
    projects.reload()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
        <p className="mt-1 text-sm text-stone-600">손글씨를 모아 설치 가능한 폰트로 만드는 작업을 프로젝트 단위로 관리합니다. 모든 작업은 이 브라우저에 저장됩니다.</p>
      </div>

      {message && (
        <Notice tone={message.tone} onClose={() => setMessage(undefined)}>
          {message.text}
        </Notice>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <Card title="새 폰트 프로젝트">
          <form onSubmit={onCreate} className="flex gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="예: 내 손글씨체"
              maxLength={80}
              className="min-w-0 flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm outline-none focus:border-accent"
              aria-label="프로젝트 이름"
            />
            <Button type="submit" variant="primary" busy={busy}>
              만들기
            </Button>
          </form>
          <p className="mt-2 text-xs text-stone-500">
            {charsets.error ? 'API에 연결되지 않아 문자 범위는 수집 화면에서 고릅니다.' : '기본 문자 범위(한글 자모, 자주 쓰는 음절, 영문, 숫자, 기호)로 시작합니다.'}
          </p>
        </Card>

        <Card title="기존 프로젝트 불러오기">
          <p className="mb-3 text-sm text-stone-600">다른 브라우저나 기기에서 내보낸 프로젝트 파일(.hfs.json)을 불러옵니다.</p>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onImport(e.target.files[0])}
          />
          <Button onClick={() => fileInput.current?.click()} busy={busy}>
            프로젝트 파일 선택
          </Button>
        </Card>
      </div>

      <Card title="최근 작업">
        {projects.loading && <Loading />}
        {projects.error && <Notice tone="error">브라우저 저장소를 열 수 없습니다: {projects.error.message}</Notice>}
        {projects.data && projects.data.length === 0 && <p className="py-6 text-sm text-stone-500">아직 프로젝트가 없습니다. 위에서 새 프로젝트를 만드세요.</p>}
        {projects.data && projects.data.length > 0 && (
          <ul className="divide-y divide-stone-200">
            {projects.data.map((p) => {
              const records = activeRecords(p)
              const done = records.filter(isCollected).length
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-4 py-3">
                  <div className="min-w-48 flex-1">
                    <Link to={`/projects/${p.id}/collect`} className="font-medium hover:text-accent">
                      {p.name}
                    </Link>
                    <div className="text-xs text-stone-500">
                      수정 {dateFmt.format(p.updatedAt)} · 템플릿 {p.templates.length}개 · 스캔 {p.scans.length}장
                    </div>
                  </div>
                  <div className="w-40">
                    <ProgressBar value={done} total={records.length} />
                    <div className="mt-1 text-xs tabular-nums text-stone-500">
                      {done} / {records.length}자 수집
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button onClick={() => navigate(`/projects/${p.id}/collect`)}>열기</Button>
                    <Button variant="ghost" onClick={() => onExport(p)}>
                      파일로 내보내기
                    </Button>
                    <Button variant="danger" onClick={() => onDelete(p)}>
                      삭제
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}
