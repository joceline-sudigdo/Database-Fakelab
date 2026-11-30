'use client'
import type { ReactNode } from 'react'
import { useCustomizerStore } from '@/stores/customizerStore'
import ArtworkUploader from './ArtworkUploader'
import FabricColorSelector from './FabricColorSelector'
import { addOn, apparelSizes, categoryLabel, isSized } from '@/utils/labels'
import { totalQty } from '@/utils/pricing'
import type { Fabric, PrintArea, PrintSize, PrintSizeOption, PrintTechnique, Product, ProductCategory, ViewSide } from '@/types'

export const areaLabel: Record<PrintArea, string> = {
  front_chest: 'Dada Depan', left_chest: 'Dada Kiri / Saku', back_a3: 'Punggung A3', left_sleeve: 'Lengan Kiri',
}
/** Nama area yang lebih tepat untuk produk non-baju. */
const areaOverride: Partial<Record<ProductCategory, Partial<Record<PrintArea, string>>>> = {
  headwear: { front_chest: 'Panel Depan Topi' },
  totebag: { front_chest: 'Sisi Depan Tas', back_a3: 'Sisi Belakang Tas' },
  tumbler: { front_chest: 'Badan Botol (Depan)', back_a3: 'Badan Botol (Belakang)' },
  pants: { front_chest: 'Paha Depan', back_a3: 'Belakang' },
}
export const areaName = (a: PrintArea, cat?: ProductCategory) => (cat && areaOverride[cat]?.[a]) ?? areaLabel[a]

export const allowedAreas = (cat: ProductCategory): PrintArea[] => {
  switch (cat) {
    case 'headwear': return ['front_chest']
    case 'pants': case 'totebag': case 'tumbler': return ['front_chest', 'back_a3']
    default: return ['front_chest', 'left_chest', 'back_a3', 'left_sleeve']
  }
}
export const areaSide = (a: PrintArea): ViewSide => (a === 'back_a3' ? 'back' : 'front')
export const areaDefaultSize: Record<PrintArea, PrintSize> = { front_chest: 'A4', left_chest: 'LOGO', back_a3: 'A3', left_sleeve: 'LOGO' }

/** Ukuran cetak maksimum yang masuk akal per kategori (topi & tumbler tidak muat A3/A4). */
export const allowedPrintSizes = (cat: ProductCategory): PrintSize[] =>
  cat === 'headwear' ? ['LOGO'] : cat === 'tumbler' ? ['LOGO', 'A5'] : ['A3', 'A4', 'A5', 'LOGO']

const fits = (list: ProductCategory[] | undefined, cat: ProductCategory) => !list?.length || list.includes(cat)
export const fabricsFor = (all: Fabric[], cat: ProductCategory) => all.filter((f) => fits(f.kategori, cat))
export const techniquesFor = (all: PrintTechnique[], cat: ProductCategory) => all.filter((t) => fits(t.kategori, cat))

const Opt = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" role="radio" aria-checked={on} onClick={onClick}
    className={`rounded-md border p-3 text-left text-sm transition-colors ${on ? 'border-primary bg-accent ring-1 ring-primary' : 'hover:bg-accent/60'}`}>{children}</button>
)
const H = ({ children }: { children: ReactNode }) => <h3 className="label-tech mb-2 mt-5 first:mt-0">{children}</h3>

export function StepProduct({ products, onProduct, onSide }: { products: Product[]; onProduct: (p: Product) => void; onSide: (s: ViewSide) => void }) {
  const { config } = useCustomizerStore()
  return (<>
    <H>Produk</H>
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      {products.map((p) => <Opt key={p.id} on={config.productId === p.id} onClick={() => onProduct(p)}><b>{categoryLabel[p.kategori]}</b><br /><span className="text-muted-foreground">{p.nama}</span></Opt>)}
    </div>
    <H>Tampilan</H>
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      <Opt on={config.side === 'front'} onClick={() => onSide('front')}>Depan</Opt>
      <Opt on={config.side === 'back'} onClick={() => onSide('back')}>Belakang</Opt>
    </div>
  </>)
}

export function StepPrint({ techniques, sizes, category, onArea }: { techniques: PrintTechnique[]; sizes: PrintSizeOption[]; category: ProductCategory; onArea: (a: PrintArea) => void }) {
  const { config, set } = useCustomizerStore()
  const t = config.artworkTransform
  const setT = (p: Partial<typeof t>) => set({ artworkTransform: { ...t, ...p } })
  const okSizes = allowedPrintSizes(category)
  const slider = (label: string, k: 'x' | 'y' | 'scale', min: number, max: number, step: number) => (
    <label className="block text-sm"><span className="flex justify-between"><span className="text-muted-foreground">{label}</span><span className="font-mono">{t[k].toFixed(2)}</span></span>
      <input type="range" min={min} max={max} step={step} value={t[k]} onChange={(e) => setT({ [k]: Number(e.target.value) })} className="w-full accent-primary" /></label>
  )
  return (<>
    <H>Teknik sablon</H>
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      {techniquesFor(techniques, category).map((x) => <Opt key={x.id} on={config.techniqueId === x.id} onClick={() => set({ techniqueId: x.id })}><b>{x.nama}</b><br /><span className="font-mono text-xs text-muted-foreground">{addOn(x.tambahan)}{x.tambahan ? '/pcs' : ''}</span></Opt>)}
    </div>
    <H>Ukuran cetak</H>
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      {sizes.filter((s) => okSizes.includes(s.id)).map((s) => <Opt key={s.id} on={config.printSize === s.id} onClick={() => set({ printSize: s.id })}><b>{s.label}</b><br /><span className="text-xs text-muted-foreground">{s.cm}</span></Opt>)}
    </div>
    <H>Area cetak</H>
    <div className="grid grid-cols-2 gap-2" role="radiogroup">
      {allowedAreas(category).map((a) => <Opt key={a} on={config.printArea === a} onClick={() => onArea(a)}>{areaName(a, category)}</Opt>)}
    </div>
    <H>Artwork</H>
    <ArtworkUploader />
    {config.artwork?.renderable && (
      <div className="mt-4 space-y-3">
        {slider('Geser horizontal', 'x', -1, 1, 0.01)}{slider('Geser vertikal', 'y', -1, 1, 0.01)}{slider('Skala', 'scale', 0.3, 1.6, 0.01)}
        <button className="btn btn-outline w-full" onClick={() => setT({ x: 0, y: 0, scale: 1 })}>Atur ulang posisi</button>
      </div>
    )}
  </>)
}

export function StepFabric({ fabrics, category }: { fabrics: Fabric[]; category: ProductCategory }) {
  const { config, set } = useCustomizerStore()
  const label = category === 'tumbler' ? 'Material' : 'Bahan'
  return (<>
    <H>{label}</H>
    <div className="grid gap-2" role="radiogroup">
      {fabricsFor(fabrics, category).map((f) => <Opt key={f.id} on={config.fabricId === f.id} onClick={() => set({ fabricId: f.id })}>
        <b>{f.nama}</b> <span className="font-mono text-xs text-muted-foreground">{f.tambahan ? addOn(f.tambahan) : 'Default'}</span><br /><span className="text-xs text-muted-foreground">{f.deskripsi}</span></Opt>)}
    </div>
    <H>Warna {category === 'tumbler' ? 'botol' : 'kain'}</H>
    <FabricColorSelector value={config.fabricColor} onChange={(c) => set({ fabricColor: c })} />
  </>)
}

export function StepSizes({ minimal, category }: { minimal: number; category: ProductCategory }) {
  const { config, set } = useCustomizerStore()
  const total = totalQty(config.sizes)
  const sized = isSized(category)
  const keys = sized ? apparelSizes : (['ALL'] as const)
  return (<>
    <H>{sized ? 'Rincian ukuran' : 'Jumlah pesanan'}</H>
    <div className={sized ? 'grid grid-cols-3 gap-3' : 'max-w-[12rem]'}>
      {keys.map((s) => (
        <label key={s} className="text-sm"><span className="label-tech">{s === 'ALL' ? 'Jumlah (pcs)' : s}</span>
          <input type="number" min={0} max={10000} step={1} inputMode="numeric" value={config.sizes[s] || ''} placeholder="0"
            onChange={(e) => { const n = Math.max(0, Math.min(10000, Math.floor(Number(e.target.value) || 0))); set({ sizes: { ...config.sizes, [s]: n } }) }}
            className="mt-1 flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 font-mono text-sm" /></label>
      ))}
    </div>
    <p className={`mt-4 font-mono text-sm ${total < minimal ? 'text-destructive' : 'text-success'}`}>Total {total} pcs · minimal {minimal} pcs</p>
  </>)
}
