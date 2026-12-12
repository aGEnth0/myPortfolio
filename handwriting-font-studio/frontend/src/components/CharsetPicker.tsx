import type { CharsetListing } from '../types/catalog'

/** Checkbox list of character sets, grouped by category. */
export function CharsetPicker({
  listing,
  selected,
  onChange,
  disabled,
}: {
  listing: CharsetListing
  selected: string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}) {
  const chosen = new Set(selected)
  const groups = Object.entries(listing.categories).map(([cat, label]) => ({
    cat,
    label,
    sets: listing.charsets.filter((c) => c.category === cat),
  }))
  const toggle = (id: string) => {
    const next = new Set(chosen)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    // Keep catalogue order so templates always come out in the same order.
    onChange(listing.charsets.filter((c) => next.has(c.id)).map((c) => c.id))
  }
  return (
    <div className="grid gap-5 md:grid-cols-2">
      {groups.map((g) => (
        <fieldset key={g.cat} disabled={disabled}>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-stone-500">{g.label}</legend>
          <div className="space-y-1.5">
            {g.sets.map((s) => (
              <label key={s.id} className="flex cursor-pointer items-start gap-2.5 rounded-md p-1.5 hover:bg-stone-50">
                <input type="checkbox" className="mt-0.5 accent-accent" checked={chosen.has(s.id)} onChange={() => toggle(s.id)} />
                <span className="text-sm">
                  <span className="font-medium">{s.name}</span>
                  <span className="ml-1.5 tabular-nums text-stone-500">{s.count}자</span>
                  <span className="block text-xs text-stone-500">{s.description}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  )
}
