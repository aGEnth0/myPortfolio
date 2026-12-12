import type { CharsetListing, GlyphEntry } from '../types/catalog'
import type { TemplateManifest } from '../types/project'

/** Base URL of the backend. Empty means same origin: Vite proxies /api in development. */
const BASE = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') ?? ''

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message)
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${BASE}/api${path}`, init)
  } catch {
    throw new ApiError(0, 'network', '백엔드 서버에 연결할 수 없습니다. 서버가 실행 중인지 확인하세요.')
  }
  if (!res.ok) {
    let code = `http_${res.status}`
    let message = `요청이 실패했습니다 (${res.status}).`
    try {
      const body = await res.json()
      const detail = body?.detail
      if (detail && typeof detail === 'object' && 'code' in detail) {
        code = detail.code
        message = detail.message
      } else if (Array.isArray(detail)) {
        message = detail.map((d: { msg?: string }) => d.msg).join(', ')
      }
    } catch {
      /* not JSON */
    }
    if (res.status >= 500 && code.startsWith('http_')) {
      message = '백엔드 서버에 연결할 수 없거나 서버 오류가 발생했습니다.'
    }
    throw new ApiError(res.status, code, message)
  }
  return res.json() as Promise<T>
}

export interface Health {
  status: string
  app: string
  version: string
}

export interface TemplateResponse {
  templateId: string
  fileName: string
  manifest: TemplateManifest
  pdfBase64: string
}

export interface ScanGlyph {
  glyphId: string
  inkRatio: number
  empty: boolean
  imageDataUrl: string
}

export interface ScanResponse {
  templateId: string
  page: number
  qrFound: boolean
  rotated: boolean
  glyphs: ScanGlyph[]
}

export const api = {
  health: () => request<Health>('/health'),
  charsets: () => request<CharsetListing>('/charsets'),
  glyphs: (ids: string[]) =>
    request<{ charsetIds: string[]; count: number; glyphs: GlyphEntry[] }>(
      `/charsets/glyphs?ids=${encodeURIComponent(ids.join(','))}`,
    ),
  createTemplate: (charsetIds: string[], projectName: string) =>
    request<TemplateResponse>('/templates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ charsetIds, projectName }),
    }),
  uploadScan: (file: File, manifests: TemplateManifest[], manual?: { templateId: string; page: number }) => {
    const form = new FormData()
    form.append('file', file)
    form.append('manifests', JSON.stringify(manifests))
    if (manual) {
      form.append('templateId', manual.templateId)
      form.append('page', String(manual.page))
    }
    return request<ScanResponse>('/scans', { method: 'POST', body: form })
  },
}
