'use client'
const swatches = ['#111316', '#2b2f36', '#ffffff', '#e8e2d6', '#8a1c1c', '#1f3a5f', '#2f4a3a', '#c9a227']

export default function FabricColorSelector({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Warna kain">
        {swatches.map((c) => (
          <button key={c} role="radio" aria-checked={value === c} aria-label={`Warna ${c}`} onClick={() => onChange(c)}
            className={`h-9 w-9 rounded border-2 ${value === c ? 'border-primary' : 'border-border'}`} style={{ background: c }} />
        ))}
        <label className="ml-1 flex items-center gap-2 text-xs text-muted-foreground">Kustom
          <input type="color" value={value} onChange={(e) => onChange(e.target.value)} className="h-9 w-12 cursor-pointer rounded bg-transparent" />
        </label>
      </div>
    </div>
  )
}
