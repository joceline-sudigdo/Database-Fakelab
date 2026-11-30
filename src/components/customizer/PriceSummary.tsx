'use client'
import { AlertTriangle, Info } from 'lucide-react'
import { formatRupiah } from '@/utils/format'
import type { DiscountTier, PriceEstimate } from '@/types'

export default function PriceSummary({ e, hari, minimal, tiers }: { e: PriceEstimate; hari: number; minimal: number; tiers: DiscountTier[] }) {
  const tier = tiers.find((t) => t.persen === null)
  const rows: [string, string][] = [
    ['Harga per pcs', formatRupiah(e.unitPrice)],
    ['Total jumlah', `${e.quantity} pcs`],
    ['Diskon grosir', e.vendorPabrik ? 'Negosiasi' : `${e.discountPercent}%`],
    ['Biaya film & screen', e.filmFee ? formatRupiah(e.filmFee) : 'Gratis'],
    ['Estimasi produksi', `${hari} hari kerja`],
  ]
  return (
    <div className="panel p-4" aria-live="polite">
      <p className="flex items-center gap-2 font-mono text-xs text-warning"><Info className="h-4 w-4" /> ESTIMASI — harga final ditetapkan admin</p>
      <dl className="mt-3 divide-y divide-border text-sm">
        {rows.map(([a, b]) => <div key={a} className="flex justify-between py-1.5"><dt className="text-muted-foreground">{a}</dt><dd className="font-mono">{b}</dd></div>)}
      </dl>
      {e.vendorPabrik
        ? <p className="mt-3 text-sm text-warning">{tier?.catatan}</p>
        : <p className="mt-3 text-2xl font-bold">{formatRupiah(e.estimatedTotal)}</p>}
      {e.belowMinimum && <p className="mt-2 flex items-start gap-2 text-sm text-destructive" role="alert"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Minimal order {minimal} pcs.</p>}
    </div>
  )
}
