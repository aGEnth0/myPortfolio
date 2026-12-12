import { useEffect, useMemo, useState } from 'react'
import { useImageUrl } from '../hooks/useImageUrl'
import { isCollected } from '../lib/project'
import type { GlyphEntry } from '../types/catalog'
import type { GlyphRecord } from '../types/project'

const PAGE = 240
const POSITION: Record<string, string> = { choseong: '초성', jungseong: '중성', jongseong: '종성' }

type Filter = 'all' | 'collected' | 'missing'

export function GlyphGrid({
  entries,
  records,
  categoryLabels,
}: {
  entries: GlyphEntry[]
  records: Record<string, GlyphRecord>
  categoryLabels: Record<string, string>
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [category, setCategory] = useState('all')
  const [query, setQuery] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<string>()

  const categories = useMemo(() => [...new Set(entries.map((e) => e.category))], [entries])
  const shown = useMemo(() => {
    const q = query.trim().toUpperCase()
    return entries.filter((e) => {
      const done = isCollected(records[e.glyphId])
      if (filter === 'collected' && !done) return false
      if (filter === 'missing' && done) return false
      if (category !== 'all' && e.category !== category) return false
      if (q && !(e.character === query.trim() || e.glyphId.includes(q) || e.unicodeHex.includes(q))) return false
      return true
    })
  }, [entries, records, filter, category, query])

  const selectedEntry = selected ? entries.find((e) => e.glyphId === selected) : undefined

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        {(['all', 'collected', 'missing'] as Filter[]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => {
              setFilter(f)
              setLimit(PAGE)
            }}
            className={`rounded-md px-3 py-1.5 ${filter === f ? 'bg-ink text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'}`}
          >
            {{ all: '전체', collected: '수집 완료', missing: '미수집' }[f]}
          </button>
        ))}
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value)
            setLimit(PAGE)
          }}
          className="rounded-md border border-stone-300 bg-white px-2 py-1.5"
          aria-label="카테고리"
        >
          <option value="all">모든 카테고리</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryLabels[c] ?? c}
            </option>
          ))}
        </select>
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="글자, ID, U+코드 검색"
          className="w-48 rounded-md border border-stone-300 px-2 py-1.5"
          aria-label="검색"
        />
        <span className="ml-auto tabular-nums text-stone-500">{shown.length}자</span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
        {shown.slice(0, limit).map((e) => (
          <GlyphCell key={e.glyphId} entry={e} record={records[e.glyphId]} active={e.glyphId === selected} onSelect={() => setSelected(e.glyphId)} />
        ))}
      </div>
      {shown.length > limit && (
        <div className="mt-4 text-center">
          <button type="button" className="text-sm text-accent hover:underline" onClick={() => setLimit((l) => l + PAGE)}>
            {Math.min(PAGE, shown.length - limit)}자 더 보기
          </button>
        </div>
      )}

      {selectedEntry && <GlyphDetail entry={selectedEntry} record={records[selectedEntry.glyphId]} onClose={() => setSelected(undefined)} />}
    </div>
  )
}

function GlyphCell({ entry, record, active, onSelect }: { entry: GlyphEntry; record?: GlyphRecord; active: boolean; onSelect: () => void }) {
  const done = isCollected(record)
  const url = useImageUrl(done ? record?.sourceImage : null)
  return (
    <button
      type="button"
      onClick={onSelect}
      className={`group relative flex aspect-square flex-col items-center justify-center rounded-lg border text-center transition ${
        active ? 'border-accent ring-2 ring-accent/30' : done ? 'border-emerald-300 bg-emerald-50/60' : 'border-stone-200 bg-white hover:border-stone-400'
      }`}
      title={`${entry.glyphId} · ${entry.unicodeHex}${entry.variantLabel ? ` · ${entry.variantLabel}` : ''}`}
    >
      {url ? (
        <img src={url} alt={entry.character} className="h-3/4 w-3/4 object-contain mix-blend-multiply" />
      ) : (
        <span className="text-2xl text-stone-800">{entry.character}</span>
      )}
      <span className="absolute bottom-1 left-1 right-1 truncate text-[10px] leading-none text-stone-500">
        {entry.variant ? `${POSITION[entry.position]} ${entry.variant} · ${entry.example}` : entry.glyphId}
      </span>
      <span className={`absolute right-1.5 top-1.5 h-2 w-2 rounded-full ${done ? 'bg-emerald-500' : 'bg-stone-300'}`} />
    </button>
  )
}

function GlyphDetail({ entry, record, onClose }: { entry: GlyphEntry; record?: GlyphRecord; onClose: () => void }) {
  const url = useImageUrl(record?.sourceImage)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  const rows: [string, string][] = [
    ['glyphId', entry.glyphId],
    ['character', entry.character],
    ['unicode', `${entry.unicodeHex}${entry.encoded ? '' : ' (위치별 형태, 별도 코드 포인트 없음)'}`],
    ['glyphName', entry.glyphName],
    ['category', entry.category],
    ['position', entry.position],
    ...(entry.variant ? ([['variant', `${entry.variant} · ${entry.variantLabel} · 예: ${entry.example}`]] as [string, string][]) : []),
    ['collectionStatus', record?.collectionStatus ?? 'pending'],
    ['sourceImage', record?.sourceImage ? `${record.sourceRef?.templateId ?? ''} · ${record.sourceRef?.page ?? ''}쪽` : '없음'],
    ['processedImage', record?.processedImage ? '있음' : '없음 (다음 단계에서 생성)'],
  ]
  return (
    <div className="fixed inset-0 z-30 flex items-end justify-center bg-black/30 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`${entry.character} 정보`}>
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold">
            {entry.character} <span className="text-sm font-normal text-stone-500">{entry.glyphId}</span>
          </h3>
          <button type="button" onClick={onClose} className="text-stone-500 hover:text-ink" aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="flex gap-5">
          <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-stone-50">
            {url ? <img src={url} alt={`${entry.character} 원본 손글씨`} className="h-full w-full object-contain" /> : <span className="text-xs text-stone-400">원본 이미지 없음</span>}
          </div>
          <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
            {rows.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="font-mono text-stone-500">{k}</dt>
                <dd className="break-all">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  )
}
