'use client'
import { areaName } from '@/components/customizer/WizardSteps'
import { categoryLabel } from '@/utils/labels'
import { formatRupiah } from '@/utils/format'
import type { Lookups } from '@/hooks/useLookups'
import type { CartItem } from '@/types'

/** Lembar spesifikasi teknis satu item: tabel spek, rincian ukuran, dan kalkulasi biaya. */
export default function ItemSummary({ item, lk, compact = false }: { item: CartItem; lk: Lookups; compact?: boolean }) {
  const c = item.config
  const e = item.estimate
  const p = lk.products.find((x) => x.id === c.productId)
  const sizes = Object.entries(c.sizes).filter(([, n]) => n > 0)
  const rows: [string, string][] = [
    ['Produk', p?.nama ?? c.productId],
    ['Bahan', lk.fabrics.find((f) => f.id === c.fabricId)?.nama ?? c.fabricId],
    ['Teknik', lk.techniques.find((t) => t.id === c.techniqueId)?.nama ?? c.techniqueId],
    ['Area cetak', `${areaName(c.printArea, p?.kategori)} · format ${c.printSize}`],
    ['Artwork', c.artwork?.fileName ?? 'Belum ada'],
  ]
  const cost: [string, string, boolean?][] = [
    [`${p?.nama ?? 'Item'} (${e.quantity} pcs × ${formatRupiah(e.unitPrice)})`, formatRupiah(e.grossSubtotal)],
    ...(e.discountPercent > 0 ? [[`Diskon grosir ${e.discountPercent}%`, `− ${formatRupiah(Math.round(e.grossSubtotal * e.discountPercent / 100))}`, true] as [string, string, boolean]] : []),
    ...(e.filmFee > 0 ? [['Afdruk film / screen (sekali bayar)', formatRupiah(e.filmFee)] as [string, string]] : []),
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="h-7 w-7 border-2 border-foreground/70" style={{ background: c.fabricColor }} aria-label={`Warna ${c.fabricColor}`} />
          <h3 className="text-2xl">{p?.nama ?? c.productId}</h3>
        </div>
        {p && <span className="tag-outline">{categoryLabel[p.kategori]}</span>}
      </div>

      <dl className="grid grid-cols-[7.5rem_1fr] border border-border text-sm">
        {rows.map(([a, b], i) => [
          <dt key={a} className={`label-tech bg-muted/60 px-3 py-2.5 ${i ? 'border-t border-border' : ''}`}>{a}</dt>,
          <dd key={a + 'v'} className={`px-3 py-2.5 ${i ? 'border-t border-border' : ''}`}>{b}</dd>,
        ])}
      </dl>

      <div>
        <p className="flex items-center justify-between"><span className="label-tech">■ Ukuran & kuantiti</span>
          <span className={`tag-outline ${e.belowMinimum ? 'border-destructive text-destructive' : ''}`}>{e.belowMinimum ? 'Di bawah MOQ' : 'Memenuhi MOQ'}</span></p>
        <div className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(4.5rem,1fr))] gap-2">
          {sizes.map(([k, n]) => (
            <div key={k} className="border border-border bg-background p-2 text-center">
              <p className="label-tech">{k === 'ALL' ? 'Jumlah' : 'Size'}</p>
              <p className="font-display text-2xl">{k === 'ALL' ? n : k}</p>
              {k !== 'ALL' && <p className="font-mono text-[10px] text-muted-foreground">{n} pcs</p>}
            </div>
          ))}
        </div>
      </div>

      {!compact && (
        <div className="border-t border-dashed border-border pt-3 font-mono text-xs">
          {cost.map(([a, b, neg]) => (
            <p key={a} className="flex justify-between gap-4 py-1"><span className="text-muted-foreground">{a}</span><span className={neg ? 'text-success' : ''}>{b}</span></p>
          ))}
          <p className="mt-1 flex justify-between gap-4 border-t border-border pt-2 font-bold"><span>Estimasi item</span><span className="text-primary">{formatRupiah(e.estimatedTotal)}</span></p>
        </div>
      )}
    </div>
  )
}
