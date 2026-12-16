'use client'
import { formatRupiah } from '@/utils/format'

interface Row { label: string; a: number; b?: number }
const short = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',').replace(',0', '') + ' jt' : n >= 1e3 ? Math.round(n / 1e3) + ' rb' : String(n))
/** Jarak garis bantu yang "bulat" (1, 2, 5 × 10^n) agar sumbu Y enak dibaca. */
const niceStep = (v: number) => {
  const p = 10 ** Math.floor(Math.log10(v)), m = v / p
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p
}

/** Grafik batang SVG; a = pemasukan (merah), b = pengeluaran (biru, opsional). Lebar penuh, garis bantu sumbu Y. */
export default function BarChart({ rows, aLabel, bLabel }: { rows: Row[]; aLabel: string; bLabel?: string }) {
  if (!rows.length) return null
  const max = Math.max(1, ...rows.flatMap((r) => [r.a, r.b ?? 0]))
  const step = niceStep(max / 3), top = Math.ceil(max / step) * step
  const W = 1000, H = 300, left = 60, base = H - 34, plot = base - 34
  const slot = (W - left) / rows.length
  const bw = Math.min(30, slot / (bLabel ? 3 : 2))
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, k) => k * step)
  const y = (v: number) => base - (v / top) * plot
  return (
    <figure>
      <figcaption className="mb-2 flex gap-5 text-sm text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px] bg-primary" />{aLabel}</span>
        {bLabel && <span className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: 'hsl(var(--info, 217 70% 46%))' }} />{bLabel}</span>}
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Grafik ${aLabel}${bLabel ? ' dan ' + bLabel : ''}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={left} x2={W} y1={y(t)} y2={y(t)} stroke="hsl(var(--border))" strokeDasharray={t ? '4 4' : undefined} />
            <text x={left - 10} y={y(t) + 4} textAnchor="end" fontSize="12" fontFamily="var(--font-code)" fill="hsl(var(--muted-foreground))">{t ? short(t) : '0'}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const cx = left + (i + 0.5) * slot
          const ax = bLabel ? cx - bw - 1 : cx - bw / 2, bx = cx + 1
          return (
            <g key={r.label}>
              <title>{`${r.label}: ${aLabel} ${formatRupiah(r.a)}${bLabel ? `, ${bLabel} ${formatRupiah(r.b ?? 0)}` : ''}`}</title>
              <rect x={ax} y={y(r.a)} width={bw} height={base - y(r.a)} rx="2" fill="hsl(var(--primary))" />
              {r.a > 0 && <text x={ax + bw / 2} y={y(r.a) - 7} textAnchor="middle" fontSize="12" fontWeight="700" fontFamily="var(--font-code)" fill="hsl(var(--foreground))">{short(r.a)}</text>}
              {bLabel && (r.b ?? 0) > 0 && (<>
                <rect x={bx} y={y(r.b!)} width={bw} height={base - y(r.b!)} rx="2" fill="hsl(var(--info, 217 70% 46%))" />
                <text x={bx + bw / 2} y={y(r.b!) - 7} textAnchor="middle" fontSize="11" fontFamily="var(--font-code)" fill="hsl(var(--muted-foreground))">{short(r.b!)}</text>
              </>)}
              <text x={cx} y={H - 10} textAnchor="middle" fontSize="13" fill="hsl(var(--muted-foreground))">{r.label}</text>
            </g>
          )
        })}
      </svg>
    </figure>
  )
}
