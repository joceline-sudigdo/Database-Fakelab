import type { CustomizerConfig, DiscountTier, Fabric, PriceEstimate, PrintSizeOption, PrintTechnique, Product, SizeKey, StoreSettings } from '@/types'

export const totalQty = (sizes: Record<SizeKey, number>): number =>
  Object.values(sizes).reduce((a, b) => a + (Number.isFinite(b) ? b : 0), 0)

/** MOQ yang berlaku = tertinggi antara MOQ global dan MOQ produk (PRD 8.5). */
export const minimalFor = (product: Product, settings: StoreSettings) => Math.max(settings.minimalOrder, product.minimalOrder)

/** ESTIMASI frontend saja. Backend kelak menjadi sumber harga final. */
export function estimatePrice(args: {
  config: CustomizerConfig; product: Product; fabric: Fabric; technique: PrintTechnique
  printSize: PrintSizeOption; tiers: DiscountTier[]; settings: StoreSettings
}): PriceEstimate {
  const { config, product, fabric, technique, printSize, tiers, settings } = args
  const unitPrice = product.hargaDasar + fabric.tambahan + technique.tambahan + printSize.tambahan
  const quantity = totalQty(config.sizes)
  const grossSubtotal = unitPrice * quantity

  const tier = [...tiers].sort((a, b) => b.minQty - a.minQty).find((t) => quantity >= t.minQty)
  const vendorPabrik = !!tier && tier.persen === null
  const discountPercent = tier?.persen ?? 0
  const filmFee = quantity >= settings.gratisFilmMinQty ? 0 : settings.biayaFilm
  const estimatedTotal = grossSubtotal * (1 - discountPercent / 100) + filmFee

  return { unitPrice, quantity, grossSubtotal, discountPercent, vendorPabrik, filmFee, estimatedTotal, belowMinimum: quantity < minimalFor(product, settings) }
}
