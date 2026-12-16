'use client'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Download, MessageCircle, Save, ShoppingBag, Trash2 } from 'lucide-react'
import ThreeDViewer, { type ViewerHandle } from '@/components/customizer/ThreeDViewer'
import PriceSummary from '@/components/customizer/PriceSummary'
import { StepFabric, StepPrint, StepProduct, StepSizes, allowedAreas, allowedPrintSizes, areaDefaultSize, areaName, areaSide, fabricsFor, techniquesFor } from '@/components/customizer/WizardSteps'
import AsyncState from '@/components/common/AsyncState'
import { useAsync } from '@/hooks/useAsync'
import { catalogService } from '@/services/catalog.service'
import { customizerService } from '@/services/customizer.service'
import { useCustomizerStore } from '@/stores/customizerStore'
import { useCartStore } from '@/stores/cartStore'
import { estimatePrice, minimalFor, totalQty } from '@/utils/pricing'
import { emptySizes, isSized } from '@/utils/labels'
import { useStoresHydrated } from '@/stores/hydrationStore'
import { formatRupiah, waLink } from '@/utils/format'
import type { CustomizerConfig, PrintArea, Product } from '@/types'

const STEPS = ['Produk', 'Teknik sablon', 'Bahan', 'Ukuran']
const SAVED_KEY = 'fakelab-saved-configs-v2'
interface Saved { id: string; savedAt: string; label: string; config: CustomizerConfig }

const readSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') } catch { return [] } }
const writeSaved = (l: Saved[]) => { try { localStorage.setItem(SAVED_KEY, JSON.stringify(l)); return true } catch { return false } }

export default function CustomizerPage() {
  const router = useRouter()
  const params = useSearchParams()
  const { config, step, set, setStep, load, editingId, reset } = useCustomizerStore()
  const cart = useCartStore()
  const prods = useAsync(() => catalogService.list(), [])
  const opt = useAsync(() => customizerService.options(), [])
  const viewer = useRef<ViewerHandle>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [saved, setSaved] = useState<Saved[]>(readSaved)

  const hydrated = useStoresHydrated()
  const [initDone, setInitDone] = useState(false)
  // Tunggu keranjang selesai dimuat dari localStorage sebelum membaca ?edit=
  useEffect(() => {
    if (!hydrated || initDone) return
    const edit = params?.get('edit')
    if (edit) { const it = cart.items.find((i) => i.id === edit); if (it) load(it.config, edit) }
    setInitDone(true)
  }, [hydrated]) // eslint-disable-line react-hooks/exhaustive-deps

  const loading = prods.loading || opt.loading
  const error = prods.error || opt.error
  const product = prods.data?.find((p) => p.id === config.productId) ?? prods.data?.[0]

  // ?produk= dari katalog: terapkan sekali setelah data produk & opsi tersedia
  useEffect(() => {
    const pr = params?.get('produk')
    if (!initDone || params?.get('edit') || !pr || !prods.data || !opt.data) return
    const p = prods.data.find((x) => x.id === pr)
    if (p) onProduct(p)
  }, [initDone, prods.data, opt.data]) // eslint-disable-line react-hooks/exhaustive-deps

  const derived = useMemo(() => {
    if (!product || !opt.data) return null
    const o = opt.data
    const fabs = fabricsFor(o.fabrics, product.kategori), techs = techniquesFor(o.techniques, product.kategori)
    const fabric = fabs.find((f) => f.id === config.fabricId) ?? fabs[0] ?? o.fabrics[0]
    const technique = techs.find((t) => t.id === config.techniqueId) ?? techs[0] ?? o.techniques[0]
    const okSizes = allowedPrintSizes(product.kategori)
    const printSize = o.printSizes.find((s) => s.id === config.printSize && okSizes.includes(s.id)) ?? o.printSizes.find((s) => okSizes.includes(s.id)) ?? o.printSizes[0]
    const [w, h] = printSize.cm.match(/\d+/g)!.map(Number)
    const effective = { ...config, productId: product.id, fabricId: fabric.id, techniqueId: technique.id, printSize: printSize.id }
    return { fabric, technique, printSize, sizeCm: { w, h }, effective, estimate: estimatePrice({ config: effective, product, fabric, technique, printSize, tiers: o.tiers, settings: o.settings }) }
  }, [product, opt.data, config])

  const flash = (ok: boolean, text: string) => setMsg({ ok, text })

  const onProduct = (p: Product) => {
    const ok = allowedAreas(p.kategori)
    const area = ok.includes(config.printArea) ? config.printArea : ok[0]
    const o = opt.data
    const fabs = o ? fabricsFor(o.fabrics, p.kategori) : [], techs = o ? techniquesFor(o.techniques, p.kategori) : []
    const okSizes = allowedPrintSizes(p.kategori)
    // Pindah antara produk berukuran (S–3XL) dan tanpa ukuran: jumlah total dipindahkan.
    const before = prods.data?.find((x) => x.id === config.productId)
    let sizes = config.sizes
    if (!before || isSized(before.kategori) !== isSized(p.kategori)) {
      const n = totalQty(config.sizes)
      sizes = isSized(p.kategori) ? { ...emptySizes(), M: n } : { ...emptySizes(), ALL: n }
    }
    set({
      productId: p.id, printArea: area, side: areaSide(area), sizes,
      fabricId: fabs.some((f) => f.id === config.fabricId) ? config.fabricId : fabs[0]?.id ?? config.fabricId,
      techniqueId: techs.some((t) => t.id === config.techniqueId) ? config.techniqueId : techs[0]?.id ?? config.techniqueId,
      printSize: okSizes.includes(config.printSize) ? config.printSize : okSizes[0],
    })
    viewer.current?.focusArea(area)
  }
  const onSide = (s: 'front' | 'back') => { set({ side: s }); viewer.current?.setView(s) }
  const onArea = (a: PrintArea) => {
    const okSizes = product ? allowedPrintSizes(product.kategori) : []
    set({ printArea: a, side: areaSide(a), printSize: okSizes.includes(areaDefaultSize[a]) ? areaDefaultSize[a] : okSizes[0] ?? areaDefaultSize[a], artworkTransform: { x: 0, y: 0, scale: 1 } })
    viewer.current?.focusArea(a)
  }

  const exportPng = async () => {
    const blob = await viewer.current?.exportPng()
    if (!blob) return flash(false, 'Mockup gagal diekspor. Pastikan pratinjau 3D tampil.')
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'fakelab-mockup.png'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    flash(true, 'Mockup PNG diunduh sesuai sudut pandang saat ini.')
  }

  const saveConfig = () => {
    const clean: CustomizerConfig = { ...config, artwork: config.artwork ? { ...config.artwork, previewUrl: undefined } : undefined }
    const next = [{ id: crypto.randomUUID(), savedAt: new Date().toISOString(), label: product?.nama ?? 'Konfigurasi', config: clean }, ...saved].slice(0, 10)
    if (!writeSaved(next)) return flash(false, 'Gagal menyimpan. Penyimpanan browser penuh atau dinonaktifkan.')
    setSaved(next)
    flash(true, 'Konfigurasi disimpan. File artwork tidak ikut tersimpan; unggah ulang saat memuat.')
  }

  const orderNow = () => {
    if (!derived || !product) return
    if (derived.estimate.belowMinimum) return flash(false, `Jumlah belum mencapai minimal order ${minimalFor(product, opt.data!.settings)} pcs.`)
    if (!config.artwork) return flash(false, 'Unggah artwork terlebih dahulu di langkah Teknik sablon.')
    const item = { id: editingId ?? crypto.randomUUID(), config: derived.effective, estimate: derived.estimate }
    editingId ? cart.update(item) : cart.add(item)
    reset(); router.push('/keranjang')
  }

  const wa = () => {
    if (!derived || !product) return
    const e = derived.estimate
    window.open(waLink(`Halo FAKELAB, saya ingin konsultasi custom:\n${product.nama}, ${derived.fabric.nama}, ${derived.technique.nama}, ${derived.printSize.label} di ${areaName(config.printArea, product.kategori)}\nJumlah ${e.quantity} pcs`), '_blank', 'noopener')
  }

  const artwork = config.artwork?.renderable && config.artwork.previewUrl && derived
    ? { url: config.artwork.previewUrl, area: config.printArea, sizeCm: derived.sizeCm, transform: config.artworkTransform } : undefined

  return (
    <section className="mx-auto max-w-7xl px-4 pb-28 pt-8 sm:px-5 lg:pb-8">
      <div className="flex flex-wrap items-center gap-3 border-b-2 border-border pb-4">
        <h1 className="text-3xl sm:text-4xl md:text-5xl">Studio <span className="accent-word">Lab</span></h1>
        <span className="tag">Status: interactive mockup</span>
        {editingId && <span className="tag-outline">Mode edit keranjang</span>}
      </div>
      <div className="mt-6">
        <AsyncState loading={loading} error={error} onRetry={() => { prods.reload(); opt.reload() }} empty={!product || !opt.data}>
          {product && opt.data && derived && (
            <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
              <div className="lg:sticky lg:top-20 lg:self-start">
                <ThreeDViewer ref={viewer} modelUrl={product.modelUrl} category={product.kategori} color={config.fabricColor} artwork={artwork} className="h-[50vh] min-h-[20rem] sm:h-[55vh] sm:min-h-[22rem]" />
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button className="btn btn-outline" onClick={saveConfig}><Save className="h-4 w-4" /> Simpan</button>
                  <button className="btn btn-primary col-span-2 sm:col-span-1" onClick={orderNow}><ShoppingBag className="h-4 w-4" /> Pesan Sekarang</button>
                  <button className="btn btn-outline" onClick={wa}><MessageCircle className="h-4 w-4" /> Chat CS</button>
                  <button className="btn btn-outline" onClick={exportPng}><Download className="h-4 w-4" /> Export Mockup</button>
                </div>
                {msg && <p role="status" className={`mt-3 text-sm ${msg.ok ? 'text-success' : 'text-destructive'}`}>{msg.text}</p>}
                {saved.length > 0 && (
                  <details className="panel mt-3 p-3 text-sm"><summary className="cursor-pointer">Konfigurasi tersimpan ({saved.length})</summary>
                    <ul className="mt-2 divide-y divide-border">
                      {saved.map((s) => (
                        <li key={s.id} className="flex items-center justify-between gap-2 py-2">
                          <span className="truncate">{s.label} · {new Date(s.savedAt).toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' })}</span>
                          <span className="flex gap-1">
                            <button className="btn btn-outline px-3 py-1" onClick={() => { load(s.config); flash(true, 'Konfigurasi dimuat.') }}>Muat</button>
                            <button aria-label="Hapus" className="rounded p-1.5 hover:text-destructive" onClick={() => { const n = saved.filter((x) => x.id !== s.id); writeSaved(n); setSaved(n) }}><Trash2 className="h-4 w-4" /></button>
                          </span>
                        </li>))}
                    </ul></details>
                )}
              </div>

              <div className="space-y-4">
                <ol className="grid grid-cols-4 gap-1" aria-label="Langkah">
                  {STEPS.map((s, i) => (
                    <li key={s}><button onClick={() => setStep((i + 1) as 1 | 2 | 3 | 4)} aria-current={step === i + 1 ? 'step' : undefined}
                      className={`flex h-full w-full flex-col items-start gap-1 border-2 px-2 py-2 text-left font-mono text-[10px] sm:flex-row sm:items-center sm:gap-1.5 font-bold uppercase tracking-wider ${step === i + 1 ? 'border-primary bg-primary text-primary-foreground shadow-hard' : step > i + 1 ? 'border-border text-foreground' : 'border-border text-muted-foreground hover:border-foreground'}`}><span className="font-display text-base leading-none">{String(i + 1).padStart(2, '0')}</span><span className="leading-tight sm:truncate">{s}</span></button></li>
                  ))}
                </ol>
                <div className="panel p-4">
                  <p className="mb-4 flex items-baseline justify-between border-b border-border pb-3"><span className="section-no">{String(step).padStart(2, '0')} //</span><span className="label-tech">{STEPS[step - 1]}</span></p>
                  {step === 1 && <StepProduct products={prods.data!} onProduct={onProduct} onSide={onSide} />}
                  {step === 2 && <StepPrint techniques={opt.data.techniques} sizes={opt.data.printSizes} category={product.kategori} onArea={onArea} />}
                  {step === 3 && <StepFabric fabrics={opt.data.fabrics} category={product.kategori} />}
                  {step === 4 && <StepSizes minimal={minimalFor(product, opt.data.settings)} category={product.kategori} />}
                  <div className="mt-6 flex justify-between gap-3">
                    <button className="btn btn-outline" disabled={step === 1} onClick={() => setStep((step - 1) as 1 | 2 | 3)}>Sebelumnya</button>
                    <button className="btn btn-primary" disabled={step === 4} onClick={() => setStep((step + 1) as 2 | 3 | 4)}>Lanjut</button>
                  </div>
                </div>
                <PriceSummary e={derived.estimate} hari={product.estimasiProduksiHari} minimal={minimalFor(product, opt.data.settings)} tiers={opt.data.tiers} />
                {editingId && <p className="text-sm text-muted-foreground">Mengedit item keranjang. <button className="text-primary underline" onClick={reset}>Batal</button></p>}
              </div>
            </div>
          )}
        </AsyncState>
      </div>
      {/* HP/tablet: estimasi & tombol pesan selalu terlihat, tidak perlu menggulir kembali ke atas */}
      {product && opt.data && derived && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t-2 border-foreground bg-background/95 px-4 py-3 backdrop-blur lg:hidden" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          {msg && !msg.ok && <p role="alert" className="mx-auto mb-2 max-w-7xl text-xs text-destructive">{msg.text}</p>}
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="label-tech">Estimasi · {derived.estimate.quantity} pcs</p>
              <p className="truncate text-lg font-bold leading-tight">{derived.estimate.vendorPabrik ? 'Nego' : formatRupiah(derived.estimate.estimatedTotal)}</p>
            </div>
            <button className="btn btn-primary shrink-0" onClick={orderNow}><ShoppingBag className="h-4 w-4" /> Pesan</button>
          </div>
        </div>
      )}
    </section>
  )
}
