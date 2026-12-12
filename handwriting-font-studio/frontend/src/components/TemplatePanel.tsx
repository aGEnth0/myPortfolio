import { useState } from 'react'
import { api, ApiError } from '../api/client'
import { getImage, putImage } from '../lib/db'
import { base64ToBlob, downloadBlob } from '../lib/files'
import type { FontProject, TemplateManifest } from '../types/project'
import { Button, Notice } from './ui'

const PER_PAGE = 42
const dateFmt = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })

export const templatePdfKey = (templateId: string) => `template-pdf:${templateId}`

/** Generates printable PDFs for the chosen sets and keeps them (and their manifests) with the project. */
export function TemplatePanel({
  project,
  glyphTotal,
  onCreated,
}: {
  project: FontProject
  glyphTotal: number
  onCreated: (manifest: TemplateManifest) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  async function generate() {
    setBusy(true)
    setError(undefined)
    try {
      const res = await api.createTemplate(project.charsetIds, project.name)
      const pdf = base64ToBlob(res.pdfBase64, 'application/pdf')
      await putImage(project.id, pdf, templatePdfKey(res.templateId))
      await onCreated(res.manifest)
      downloadBlob(pdf, res.fileName)
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function redownload(m: TemplateManifest) {
    const blob = await getImage(templatePdfKey(m.templateId))
    if (blob) downloadBlob(blob, `${project.name}-${m.templateId}.pdf`)
    else setError('이 템플릿의 PDF가 브라우저에 없습니다. 새로 생성하세요.')
  }

  const pages = Math.ceil(glyphTotal / PER_PAGE)
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={generate} busy={busy} disabled={!project.charsetIds.length}>
          PDF 템플릿 생성
        </Button>
        <span className="text-sm text-stone-600">
          {glyphTotal ? `${glyphTotal}자 · A4 ${pages}쪽 (쪽당 최대 ${PER_PAGE}자, 칸 24mm)` : '문자 범위를 먼저 고르세요.'}
        </span>
      </div>
      {error && (
        <Notice tone="error" onClose={() => setError(undefined)}>
          {error}
        </Notice>
      )}
      {project.templates.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="text-xs text-stone-500">
            <tr>
              <th className="py-1 font-normal">템플릿</th>
              <th className="py-1 font-normal">생성</th>
              <th className="py-1 font-normal">글자 / 쪽</th>
              <th className="py-1 font-normal">스캔한 쪽</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {[...project.templates].reverse().map((m) => {
              const scanned = new Set(project.scans.filter((s) => s.templateId === m.templateId).map((s) => s.page))
              return (
                <tr key={m.templateId}>
                  <td className="py-2 font-mono text-xs">{m.templateId}</td>
                  <td className="py-2 text-stone-600">{dateFmt.format(new Date(m.createdAt))}</td>
                  <td className="py-2 tabular-nums">
                    {m.glyphCount}자 / {m.pageCount}쪽
                  </td>
                  <td className="py-2 tabular-nums">
                    {scanned.size} / {m.pageCount}
                  </td>
                  <td className="py-2 text-right">
                    <Button variant="ghost" onClick={() => redownload(m)}>
                      PDF 다시 받기
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </div>
  )
}
