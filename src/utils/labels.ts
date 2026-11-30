import type { OrderStatus, ProductCategory, SizeKey } from '@/types'
import { inputClass } from '@/components/ui/input'

export const categoryLabel: Record<ProductCategory, string> = {
  tshirt: 'Kaos', polo: 'Polo', kemeja: 'Kemeja', hoodie: 'Hoodie', outerwear: 'Jaket',
  pants: 'Celana', headwear: 'Topi', totebag: 'Totebag', tumbler: 'Botol/Tumbler',
}
export const categories = Object.keys(categoryLabel) as ProductCategory[]

/** Kategori tanpa ukuran baju: cukup satu kolom jumlah (PRD FR-KON-05). */
export const unsizedCategories: ProductCategory[] = ['headwear', 'totebag', 'tumbler']
export const isSized = (c: ProductCategory) => !unsizedCategories.includes(c)
export const apparelSizes: SizeKey[] = ['S', 'M', 'L', 'XL', '2XL', '3XL']
export const emptySizes = (): Record<SizeKey, number> => ({ S: 0, M: 0, L: 0, XL: 0, '2XL': 0, '3XL': 0, ALL: 0 })

export const modelFor: Record<ProductCategory, string> = {
  tshirt: '/models/tshirt.glb', polo: '/models/polo.glb', kemeja: '/models/kemeja.glb', hoodie: '/models/hoodie.glb',
  outerwear: '/models/jacket.glb', pants: '/models/pants.glb', headwear: '/models/cap.glb',
  totebag: '/models/totebag.glb', tumbler: '/models/tumbler.glb',
}

export const addOn = (n: number) =>
  n === 0 ? 'Termasuk' : `${n > 0 ? '+' : '−'}Rp ${new Intl.NumberFormat('id-ID').format(Math.abs(n))}`

export const statusLabel: Record<OrderStatus, string> = {
  pending: 'Menunggu Konfirmasi', perlu_klarifikasi: 'Perlu Klarifikasi',
  menunggu_pembayaran: 'Menunggu Pembayaran', menunggu_verifikasi: 'Menunggu Verifikasi',
  diproses: 'Diproses', dikirim: 'Dikirim / Siap Diambil', selesai: 'Selesai', dibatalkan: 'Dibatalkan',
}
export const statusList = Object.keys(statusLabel) as OrderStatus[]
export const finalStatuses: OrderStatus[] = ['selesai', 'dibatalkan']

/** Status yang boleh dipilih admin secara manual dari status saat ini.
 *  Penetapan harga, verifikasi, dan tolak bukti bayar punya tombol sendiri. */
export const manualTransitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ['perlu_klarifikasi', 'dibatalkan'],
  perlu_klarifikasi: ['dibatalkan'],
  menunggu_pembayaran: ['perlu_klarifikasi', 'dibatalkan'],
  menunggu_verifikasi: ['dibatalkan'],
  diproses: ['dikirim', 'dibatalkan'],
  dikirim: ['selesai'],
  selesai: [],
  dibatalkan: [],
}

export const inputCls = inputClass
