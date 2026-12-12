import { useRef, useState } from 'react'
import { api, ApiError } from '../api/client'
import type { FontProject } from '../types/project'
import { Button, Notice } from './ui'

export interface ScanOutcome {
  fileName: string
  page: number
  templateId: string
  filled: number
  empty: number
}

type Result = { file: string; ok: true; text: string } | { file: string; ok: false; text: string }

/**
 * Upload scans or photos of filled-in pages. The backend finds the page via its QR code; when the
 * code is unreadable the user picks the template and page and retries.
 */
export function ScanUploader({
  project,
  onScanned,
}: {
  project: FontProject
  onScanned: (file: File, scan: Awaited<ReturnType<typeof api.uploadScan>>) => Promise<ScanOutcome>
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [manualFor, setManualFor] = useState<File>()
  const [manualTemplate, setManualTemplate] = useState('')
  const [manualPage, setManualPage] = useState(1)

  async function upload(file: File, manual?: { templateId: string; page: number }): Promise<Result> {
    try {
      const scan = await api.uploadScan(file, project.templates, manual)
      const o = await onScanned(file, scan)
      return {
        file: file.name,
        ok: true,
        text: `${o.templateId} ${o.page}쪽: ${o.filled}자 저장, 빈 칸 ${o.empty}개${scan.rotated ? ' (뒤집힌 쪽을 바로 세움)' : ''}`,
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'qr_not_found' && !manual) {
        setManualFor(file)
        setManualTemplate(project.templates.at(-1)?.templateId ?? '')
        setManualPage(1)
      }
      return { file: file.name, ok: false, text: err instanceof ApiError ? err.message : String(err) }
    }
  }

  async function onFiles(files: FileList) {
    setBusy(true)
    setManualFor(undefined)
    const out: Result[] = []
    for (const f of Array.from(files)) out.push(await upload(f)) // one at a time: each save builds on the last
    setResults(out)
    setBusy(false)
    if (input.current) input.current.value = ''
  }

  async function retryManual() {
    if (!manualFor) return
    setBusy(true)
    const r = await upload(manualFor, { templateId: manualTemplate, page: manualPage })
    setResults((prev) => [...prev.filter((p) => p.file !== manualFor.name), r])
    if (r.ok) setManualFor(undefined)
    setBusy(false)
  }

  const manualManifest = project.templates.find((t) => t.templateId === manualTemplate)
  const noTemplates = project.templates.length === 0

  return (
    <div className="space-y-4">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/tiff,image/bmp"
        multiple
        className="hidden"
        onChange={(e) => e.target.files?.length && onFiles(e.target.files)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => input.current?.click()} busy={busy} disabled={noTemplates}>
          스캔 이미지 올리기
        </Button>
        <span className="text-sm text-stone-600">
          {noTemplates ? '템플릿을 먼저 생성하고 인쇄해 작성하세요.' : 'PNG·JPEG 스캔 또는 사진. 여러 장을 한 번에 고를 수 있습니다.'}
        </span>
      </div>

      {results.map((r, i) => (
        <Notice key={i} tone={r.ok ? 'success' : 'error'}>
          <span className="font-medium">{r.file}</span> — {r.text}
        </Notice>
      ))}

      {manualFor && (
        <div className="flex flex-wrap items-end gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
          <div className="w-full text-amber-900">“{manualFor.name}”의 템플릿과 쪽 번호를 골라 주세요.</div>
          <label className="flex flex-col gap-1">
            템플릿
            <select value={manualTemplate} onChange={(e) => setManualTemplate(e.target.value)} className="rounded-md border border-stone-300 bg-white px-2 py-1.5">
              {project.templates.map((t) => (
                <option key={t.templateId} value={t.templateId}>
                  {t.templateId} ({t.pageCount}쪽)
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            쪽
            <input
              type="number"
              min={1}
              max={manualManifest?.pageCount ?? 1}
              value={manualPage}
              onChange={(e) => setManualPage(Number(e.target.value))}
              className="w-20 rounded-md border border-stone-300 px-2 py-1.5"
            />
          </label>
          <Button onClick={retryManual} busy={busy} disabled={!manualTemplate}>
            이 쪽으로 다시 처리
          </Button>
        </div>
      )}
    </div>
  )
}
