export type ApiSizeKey = 'S' | 'M' | 'L' | 'XL' | '2XL' | '3XL' | 'ALL'

export interface PricingTierInput {
  min_qty: number
  persen: number | null
  catatan?: string | null
}

export interface PricingSettingsInput {
  biaya_film: number
  gratis_film_min_qty: number
  minimal_order: number
}

export interface QuoteInput {
  harga_dasar: number
  minimal_order_produk: number
  tambahan_bahan: number
  tambahan_teknik: number
  tambahan_ukuran_cetak: number
  sizes: Partial<Record<ApiSizeKey, number>>
  tiers: PricingTierInput[]
  settings: PricingSettingsInput
}

export interface PriceEstimateResult {
  unit_price: number
  quantity: number
  gross_subtotal: number
  discount_percent: number
  vendor_pabrik: boolean
  film_fee: number
  estimated_total: number
  below_minimum: boolean
  minimal_order: number
}

export function totalQty(sizes: Partial<Record<ApiSizeKey, number>>): number {
  return Object.values(sizes).reduce((sum, val) => sum + (Number.isFinite(val) && (val ?? 0) > 0 ? Math.floor(val!) : 0), 0)
}

export function minimalFor(productMinOrder: number, globalMinOrder: number): number {
  return Math.max(globalMinOrder, productMinOrder)
}

/**
 * Port 1:1 dari src/utils/pricing.ts (PRD HRG-01).
 * Uang dikembalikan dalam integer rupiah.
 */
export function calculatePrice(input: QuoteInput): PriceEstimateResult {
  const unit_price =
    input.harga_dasar + input.tambahan_bahan + input.tambahan_teknik + input.tambahan_ukuran_cetak
  const quantity = totalQty(input.sizes)
  const gross_subtotal = unit_price * quantity

  const tier = [...input.tiers]
    .sort((a, b) => b.min_qty - a.min_qty)
    .find((t) => quantity >= t.min_qty)

  const vendor_pabrik = Boolean(tier && tier.persen === null)
  const discount_percent = tier?.persen !== null && tier?.persen !== undefined ? Number(tier.persen) : 0
  const film_fee = quantity >= input.settings.gratis_film_min_qty ? 0 : input.settings.biaya_film
  const estimated_total = Math.round(gross_subtotal * (1 - discount_percent / 100) + film_fee)
  const minimal_order = minimalFor(input.minimal_order_produk, input.settings.minimal_order)

  return {
    unit_price,
    quantity,
    gross_subtotal,
    discount_percent,
    vendor_pabrik,
    film_fee,
    estimated_total,
    below_minimum: quantity < minimal_order,
    minimal_order,
  }
}
