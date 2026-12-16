'use client'
import { useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Info } from 'lucide-react'
import PageHeader from '@/components/common/PageHeader'
import AsyncState from '@/components/common/AsyncState'
import { useAsync } from '@/hooks/useAsync'
import { catalogService } from '@/services/catalog.service'
import { customizerService } from '@/services/customizer.service'
import { estimatePrice, minimalFor } from '@/utils/pricing'
import { fabricsFor, techniquesFor } from '@/components/customizer/WizardSteps'
import { formatRupiah, waLink } from '@/utils/format'
import { addOn, categoryLabel, inputCls } from '@/utils/labels'
import type { CustomizerConfig, PrintSize } from '@/types'

const Table = ({ judul, rows }: { judul: string; rows: [string, string][] }) => (
  <div className="panel p-5">
    <h3 className="font-bold">{judul}</h3>
    <dl className="mt-3 divide-y divide-border text-sm">
      {rows.map(([a, b]) => <div key={a} className="flex justify-between gap-4 py-2"><dt className="text-muted-foreground">{a}</dt><dd className="shrink-0 whitespace-nowrap text-right font-mono">{b}</dd></div>)}
    </dl>
  </div>
)

export default function PricelistPage() {
  const prod = useAsync(() => catalogService.list(), [])
  const opt = useAsync(() => customizerService.options(), [])
  const [productId, setProductId] = useState('')
  const [fabricId, setFabricId] = useState('')
  const [techniqueId, setTechniqueId] = useState('')
  const [printSize, setPrintSize] = useState<PrintSize>('A4')
  const [qtyRaw, setQtyRaw] = useState('24')

  const loading = prod.loading || opt.loading
  const error = prod.error || opt.error
  const qty = Number(qtyRaw)
  const qtyValid = Number.isInteger(qty) && qty > 0 && qty <= 100000

  const sim = useMemo(() => {
    if (!prod.data || !opt.data || !qtyValid) return null
    const product = prod.data.find((p) => p.id === productId) ?? prod.data[0]
    const fabs = fabricsFor(opt.data.fabrics, product.kategori), techs = techniquesFor(opt.data.techniques, product.kategori)
    const fabric = fabs.find((f) => f.id === fabricId) ?? fabs[0] ?? opt.data.fabrics[0]
    const technique = techs.find((t) => t.id === techniqueId) ?? techs[0] ?? opt.data.techniques[0]
    const ps = opt.data.printSizes.find((s) => s.id === printSize)!
    const config = { sizes: { S: 0, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0, ALL: qty } } as CustomizerConfig
    return { product, fabs, techs, fabric, technique, est: estimatePrice({ config, product, fabric, technique, printSize: ps, tiers: opt.data.tiers, settings: opt.data.settings }) }
  }, [prod.data, opt.data, productId, fabricId, techniqueId, printSize, qty, qtyValid])

  const result = sim?.est ?? null
  const sel = inputCls
  const reload = () => { prod.reload(); opt.reload() }

  return (
    <>
      <PageHeader judul="Pricelist & Simulasi" deskripsi="Semua angka di halaman ini adalah estimasi. Harga final ditetapkan admin saat pesanan dikonfirmasi." />
      <section className="mx-auto max-w-7xl space-y-12 px-4 py-10 sm:px-5">
        <AsyncState loading={loading} error={error} onRetry={reload} empty={!prod.data || !opt.data}>
          {prod.data && opt.data && (<>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              <Table judul="Harga mulai dari" rows={prod.data.map((p) => [`${p.nama} (${categoryLabel[p.kategori]})`, formatRupiah(p.hargaDasar)])} />
              <Table judul="Teknik sablon" rows={opt.data.techniques.map((t) => [t.nama, addOn(t.tambahan) + (t.tambahan ? '/pcs' : '')])} />
              <Table judul="Bahan" rows={opt.data.fabrics.map((f) => [f.nama, f.tambahan ? addOn(f.tambahan) : 'Default'])} />
              <Table judul="Ukuran sablon" rows={opt.data.printSizes.map((s) => [`${s.label} (${s.cm})`, addOn(s.tambahan)])} />
              <Table judul="Diskon grosir" rows={opt.data.tiers.map((t) => [`${t.minQty}+ pcs`, t.persen === null ? 'Vendor Pabrik' : `${t.persen}%`])} />
              <Table judul="Biaya & ketentuan" rows={[
                ['Biaya film & screen', formatRupiah(opt.data.settings.biayaFilm)],
                ['Gratis film mulai', `${opt.data.settings.gratisFilmMinQty} pcs`],
                ['Minimal order', `${opt.data.settings.minimalOrder} pcs`],
              ]} />
            </div>

            <div className="panel grid gap-8 p-4 sm:p-6 lg:grid-cols-2">
              <div className="space-y-4">
                <h2 className="text-2xl font-bold">Simulasi harga</h2>
                <label className="block"><span className="label-tech">Produk</span>
                  <select className={sel} value={productId || prod.data[0].id} onChange={(e) => setProductId(e.target.value)}>{prod.data.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}</select></label>
                <label className="block"><span className="label-tech">Bahan</span>
                  <select className={sel} value={sim?.fabric.id} onChange={(e) => setFabricId(e.target.value)}>{sim?.fabs.map((f) => <option key={f.id} value={f.id}>{f.nama}</option>)}</select></label>
                <label className="block"><span className="label-tech">Teknik sablon</span>
                  <select className={sel} value={sim?.technique.id} onChange={(e) => setTechniqueId(e.target.value)}>{sim?.techs.map((t) => <option key={t.id} value={t.id}>{t.nama}</option>)}</select></label>
                <label className="block"><span className="label-tech">Ukuran sablon</span>
                  <select className={sel} value={printSize} onChange={(e) => setPrintSize(e.target.value as PrintSize)}>{opt.data.printSizes.map((s) => <option key={s.id} value={s.id}>{s.label} — {s.cm}</option>)}</select></label>
                <label className="block"><span className="label-tech">Jumlah (pcs)</span>
                  <input className={sel} inputMode="numeric" value={qtyRaw} onChange={(e) => setQtyRaw(e.target.value)} aria-invalid={!qtyValid} />
                  {!qtyValid && <span className="mt-1 block text-xs text-destructive" role="alert">Masukkan bilangan bulat antara 1 dan 100.000.</span>}</label>
              </div>

              <div aria-live="polite">
                <p className="flex items-center gap-2 font-mono text-xs text-warning"><Info className="h-4 w-4" /> ESTIMASI — bukan harga final</p>
                {result ? (
                  <dl className="mt-4 divide-y divide-border text-sm">
                    {([
                      ['Harga per pcs', formatRupiah(result.unitPrice)],
                      ['Jumlah', `${result.quantity} pcs`],
                      ['Subtotal', formatRupiah(result.grossSubtotal)],
                      ['Diskon grosir', result.vendorPabrik ? 'Negosiasi' : `${result.discountPercent}%`],
                      ['Biaya film & screen', result.filmFee ? formatRupiah(result.filmFee) : 'Gratis'],
                    ] as [string, string][]).map(([a, b]) => <div key={a} className="flex justify-between gap-3 py-2"><dt className="text-muted-foreground">{a}</dt><dd className="shrink-0 whitespace-nowrap text-right font-mono">{b}</dd></div>)}
                  </dl>
                ) : <p className="mt-4 text-sm text-muted-foreground">Isi jumlah yang valid untuk melihat estimasi.</p>}
                {result && !result.vendorPabrik && <p className="mt-4 text-3xl font-bold">{formatRupiah(result.estimatedTotal)}</p>}
                {result?.vendorPabrik && (
                  <div className="mt-4 rounded border border-warning/40 p-4 text-sm">
                    <p>Jumlah 100 pcs ke atas masuk kategori Vendor Pabrik. Harga dinegosiasikan, tanpa diskon otomatis.</p>
                    <a className="btn btn-primary mt-3" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin negosiasi untuk ${result.quantity} pcs.`)}>Nego via WhatsApp</a>
                  </div>
                )}
                {result?.belowMinimum && <p className="mt-4 flex items-start gap-2 text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> Di bawah minimal order {sim ? minimalFor(sim.product, opt.data.settings) : opt.data.settings.minimalOrder} pcs.</p>}
                <Link href="/customizer" className="btn btn-outline mt-6">Lanjut ke Studio Customizer</Link>
              </div>
            </div>
          </>)}
        </AsyncState>
      </section>
    </>
  )
}
