import { apiFetch } from './api'
import { bumpLookups } from './lookupCache'
import type { DiscountTier, Fabric, PrintSize, PrintSizeOption, PrintTechnique, ProductCategory, StoreSettings } from '@/types'

interface ApiLookups {
  categories: Array<{ id: number; kode: ProductCategory; nama: string }>
  fabrics: Array<{ id: number; nama: string; tambahan: number; deskripsi: string | null; kategori: ProductCategory[] }>
  techniques: Array<{ id: number; nama: string; tambahan: number; deskripsi: string | null; kategori: ProductCategory[] }>
  print_sizes: Array<{ kode: PrintSize; label: string; dimensi: string; tambahan: number }>
  discount_tiers: Array<{ id: number; min_qty: number; persen: number | null; catatan: string | null }>
  settings: { biaya_film: number; gratis_film_min_qty: number; minimal_order: number }
}

export const customizerService = {
  options: async () => {
    const data = await apiFetch<ApiLookups>('/lookups')
    const fabrics: Fabric[] = data.fabrics.map((f) => ({
      id: String(f.id),
      nama: f.nama,
      tambahan: f.tambahan,
      deskripsi: f.deskripsi ?? '',
      kategori: f.kategori?.length ? f.kategori : undefined,
    }))
    const techniques: PrintTechnique[] = data.techniques.map((t) => ({
      id: String(t.id),
      nama: t.nama,
      tambahan: t.tambahan,
      deskripsi: t.deskripsi ?? '',
      kategori: t.kategori?.length ? t.kategori : undefined,
    }))
    const printSizes: PrintSizeOption[] = data.print_sizes.map((ps) => ({
      id: ps.kode,
      label: ps.label,
      cm: ps.dimensi,
      tambahan: ps.tambahan,
    }))
    const tiers: DiscountTier[] = data.discount_tiers.map((t) => ({
      minQty: t.min_qty,
      persen: t.persen,
      catatan: t.catatan ?? undefined,
    }))
    const settings: StoreSettings = {
      biayaFilm: data.settings.biaya_film,
      gratisFilmMinQty: data.settings.gratis_film_min_qty,
      minimalOrder: data.settings.minimal_order,
    }
    return { fabrics, techniques, printSizes, tiers, settings }
  },

  saveFabrics: async (v: Fabric[]): Promise<boolean> => {
    const lookups = await apiFetch<ApiLookups>('/lookups')
    const catByCode = new Map(lookups.categories.map((c) => [c.kode, c.id]))
    for (const f of v) {
      const category_ids = f.kategori?.map((k) => catByCode.get(k)).filter((x): x is number => !!x)
      const payload = {
        nama: f.nama.trim(),
        tambahan: Math.round(f.tambahan),
        deskripsi: f.deskripsi || null,
        ...(category_ids ? { category_ids } : {}),
      }
      const numId = Number(f.id)
      if (Number.isInteger(numId) && numId > 0) {
        await apiFetch(`/admin/fabrics/${numId}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await apiFetch('/admin/fabrics', { method: 'POST', body: JSON.stringify(payload) })
      }
    }
    bumpLookups()
    return true
  },

  saveTechniques: async (v: PrintTechnique[]): Promise<boolean> => {
    const lookups = await apiFetch<ApiLookups>('/lookups')
    const catByCode = new Map(lookups.categories.map((c) => [c.kode, c.id]))
    for (const t of v) {
      const category_ids = t.kategori?.map((k) => catByCode.get(k)).filter((x): x is number => !!x)
      const payload = {
        nama: t.nama.trim(),
        tambahan: Math.round(t.tambahan),
        deskripsi: t.deskripsi || null,
        ...(category_ids ? { category_ids } : {}),
      }
      const numId = Number(t.id)
      if (Number.isInteger(numId) && numId > 0) {
        await apiFetch(`/admin/techniques/${numId}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await apiFetch('/admin/techniques', { method: 'POST', body: JSON.stringify(payload) })
      }
    }
    bumpLookups()
    return true
  },

  savePrintSizes: async (v: PrintSizeOption[]): Promise<boolean> => {
    for (const ps of v) {
      await apiFetch(`/admin/print-sizes/${encodeURIComponent(ps.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ label: ps.label, dimensi: ps.cm, tambahan: Math.round(ps.tambahan) }),
      })
    }
    bumpLookups()
    return true
  },

  saveTiers: async (v: DiscountTier[]): Promise<boolean> => {
    const lookups = await apiFetch<ApiLookups>('/lookups')
    for (const t of v) {
      const existing = lookups.discount_tiers.find((x) => x.min_qty === t.minQty)
      const payload = { min_qty: t.minQty, persen: t.persen, catatan: t.catatan ?? null }
      if (existing) {
        await apiFetch(`/admin/discount-tiers/${existing.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
      } else {
        await apiFetch('/admin/discount-tiers', { method: 'POST', body: JSON.stringify(payload) })
      }
    }
    bumpLookups()
    return true
  },

  saveSettings: async (s: StoreSettings): Promise<boolean> => {
    await apiFetch('/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        biaya_film: String(s.biayaFilm),
        gratis_film_min_qty: String(s.gratisFilmMinQty),
        minimal_order: String(s.minimalOrder),
      }),
    })
    bumpLookups()
    return true
  },
}
