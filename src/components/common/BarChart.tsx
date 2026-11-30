'use client'
import { formatRupiah } from '@/utils/format'

interface Row { label: string; a: number; b?: number }
const short = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.0', '') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n))

/** Grafik batang SVG sederhana; a = pemasukan, b = pengeluaran (opsional). */
export default function BarChart({ rows, aLabel, bLabel }: { rows: Row[]; aLabel: string; bLabel?: string }) {
  if (!rows.length) return null
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b ?? 0]))
  const W = Math.max(320, rows.length * 70), H = 180, base = H - 24
  const bw = bLabel ? 18 : 30
  return (
    <figure>
      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} style={{ minWidth: W }} className="h-48 w-full" role="img" aria-label={`Grafik ${aLabel}${bLabel ? ' dan ' + bLabel : ''}`}>
          <line x1="0" x2={W} y1={base} y2={base} stroke="hsl(var(--border))" strokeOpacity="0.5" />
          {rows.map((r, i) => {
            const cx = (i + 0.5) * (W / rows.length)
            const ha = (r.a / max) * (base - 16), hb = ((r.b ?? 0) / max) * (base - 16)
            return (
              <g key={r.label}>
                <title>{`${r.label}: ${aLabel} ${formatRupiah(r.a)}${bLabel ? `, ${bLabel} ${formatRupiah(r.b ?? 0)}` : ''}`}</title>
                <rect x={cx - (bLabel ? bw : bw / 2)} y={base - ha} width={bw} height={ha} fill="hsl(var(--primary))" />
                {bLabel && <rect x={cx} y={base - hb} width={bw} height={hb} fill="hsl(var(--muted-foreground))" />}
                <text x={cx} y={H - 8} textAnchor="middle" fontSize="10" fill="hsl(var(--muted-foreground))">{r.label}</text>
                <text x={cx - (bLabel ? bw / 2 : 0)} y={base - ha - 3} textAnchor="middle" fontSize="9" fill="hsl(var(--foreground))">{short(r.a)}</text>
              </g>
            )
          })}
        </svg>
      </div>
      <figcaption className="mt-1 flex gap-4 font-mono text-xs text-muted-foreground">
        <span><span className="mr-1 inline-block h-2 w-2 bg-primary" />{aLabel}</span>
        {bLabel && <span><span className="mr-1 inline-block h-2 w-2 bg-muted-foreground" />{bLabel}</span>}
      </figcaption>
    </figure>
  )
}
