import { mockDiscountTiers, mockFabrics, mockPrintSizes, mockProducts, mockSettings, mockTechniques } from './data'
import { estimatePrice } from '@/utils/pricing'
import { emptySizes, isSized } from '@/utils/labels'
import { dpAmount } from '@/utils/payment'
import type { CartItem, CustomizerConfig, Expense, Invoice, Order, OrderMode, OrderStatus, Payment, PaymentAccount, PaymentSettings, PaymentStage, PrintArea, PrintSize, StatusEntry } from '@/types'

function item(id: string, productId: string, qty: number, o: { fabric?: string; tech?: string; ps?: PrintSize; area?: PrintArea } = {}): CartItem {
  const m = Math.floor(qty / 2)
  const unsized = !isSized(mockProducts.find((p) => p.id === productId)!.kategori)
  const config: CustomizerConfig = {
    productId, side: o.area === 'back_a3' ? 'back' : 'front', techniqueId: o.tech ?? 't-plastisol', printSize: o.ps ?? 'A4',
    printArea: o.area ?? 'front_chest', fabricId: o.fabric ?? 'f-24s', fabricColor: '#2b2f36',
    sizes: unsized ? { ...emptySizes(), ALL: qty } : { ...emptySizes(), M: m, L: qty - m },
    artwork: { fileName: 'desain.png', mime: 'image/png', renderable: true }, artworkTransform: { x: 0, y: 0, scale: 1 },
  }
  const estimate = estimatePrice({
    config, product: mockProducts.find((p) => p.id === productId)!, fabric: mockFabrics.find((f) => f.id === config.fabricId)!,
    technique: mockTechniques.find((t) => t.id === config.techniqueId)!, printSize: mockPrintSizes.find((s) => s.id === config.printSize)!,
    tiers: mockDiscountTiers, settings: mockSettings,
  })
  return { id, config, estimate }
}

const FLOW: OrderStatus[] = ['menunggu_pembayaran', 'menunggu_verifikasi', 'diproses', 'dikirim', 'selesai']
const at = (d: string, plus = 0) => new Date(new Date(d + 'T03:00:00Z').getTime() + plus * 86400000).toISOString()

function order(kode: string, d: string, status: OrderStatus, items: CartItem[], mode: OrderMode = 'langsung_bayar', paid = false): Order {
  const est = items.reduce((s, i) => s + i.estimate.estimatedTotal, 0)
  const idx = FLOW.indexOf(status)
  const riwayat: StatusEntry[] = mode === 'mau_nawar' ? [{ status: 'pending', waktu: at(d) }] : []
  if (mode === 'langsung_bayar') FLOW.slice(0, Math.max(idx, 0) + 1).forEach((s, i) => riwayat.push({ status: s, waktu: at(d, i) }))
  if (status === 'dibatalkan' || status === 'perlu_klarifikasi') riwayat.push({ status, waktu: at(d, 1), catatan: status === 'perlu_klarifikasi' ? 'File logo buram, mohon kirim ulang versi resolusi tinggi.' : undefined })
  return {
    kode, userId: 'u1', customerNama: 'Budi Pelanggan', tanggal: at(d), mode, status, items,
    alamat: { nama: 'Budi Pelanggan', telepon: '081234567890', alamat: 'Jl. Contoh No. 10', kota: 'Gresik', kodePos: '61111' },
    catatan: '', estimasiTotal: est,
    hargaFinal: mode === 'langsung_bayar' ? Math.round(est) : null,
    // catatanNego juga dipakai untuk catatan klarifikasi dari admin
    catatanNego: status === 'perlu_klarifikasi' ? 'File logo buram, mohon kirim ulang versi resolusi tinggi.' : '',
    diverifikasiPada: paid ? at(d, 1) : undefined,
    lunasPada: paid && status !== 'diproses' ? at(d, 1) : undefined,
    riwayat,
  }
}

const rawOrders = (): Order[] => [
  order('FL-260815-0001', '2026-08-15', 'selesai', [item('a', 'p-tshirt', 60)], 'langsung_bayar', true),
  order('FL-260910-0002', '2026-09-10', 'selesai', [item('b', 'p-cap', 36, { tech: 't-hd3d', ps: 'LOGO', fabric: 'f-twill' })], 'langsung_bayar', true),
  order('FL-261001-0008', '2026-10-01', 'dibatalkan', [item('c', 'p-pants', 12, { fabric: 'f-drill' })]),
  order('FL-261005-0003', '2026-10-05', 'selesai', [item('d', 'p-jacket', 24, { fabric: 'f-fleece', ps: 'A3', area: 'back_a3' })], 'langsung_bayar', true),
  order('FL-261020-0004', '2026-10-20', 'diproses', [item('e', 'p-tshirt', 48, { tech: 't-dtf' })], 'langsung_bayar', true),
  order('FL-261108-0005', '2026-11-08', 'menunggu_pembayaran', [item('f', 'p-tshirt', 24)]),
  order('FL-261115-0006', '2026-11-15', 'pending', [item('g', 'p-tshirt', 120)], 'mau_nawar'),
  order('FL-261120-0007', '2026-11-20', 'menunggu_verifikasi', [item('h', 'p-totebag', 48, { fabric: 'f-canvas' })]),
  order('FL-261124-0009', '2026-11-24', 'perlu_klarifikasi', [item('i', 'p-tumbler', 30, { fabric: 'f-stainless', tech: 't-laser', ps: 'LOGO' })], 'mau_nawar'),
  order('FL-261126-0010', '2026-11-26', 'dikirim', [item('j', 'p-hoodie', 24, { fabric: 'f-fleece', tech: 't-bordir', ps: 'LOGO', area: 'left_chest' })], 'langsung_bayar', true),
]

// ── Pembayaran contoh ────────────────────────────────────────────────────────
export const seedPaymentSettings = (): PaymentSettings => ({ batasBayarJam: 24, dpPersen: 50, minimalDp: 1000000 })
export const seedAccounts = (): PaymentAccount[] => [
  { id: 'acc-bca', metode: 'bank', nama: 'BCA', nomor: '1234567890', atasNama: 'FAKELAB (contoh)', aktif: true },
  { id: 'acc-mandiri', metode: 'bank', nama: 'Mandiri', nomor: '1300012345678', atasNama: 'FAKELAB (contoh)', aktif: true },
  { id: 'acc-qris', metode: 'qris', nama: 'QRIS FAKELAB', nomor: 'NMID ID1026000000001', atasNama: 'FAKELAB (contoh)', aktif: true },
]

/** Kode unik deterministik supaya tabel pesanan & pembayaran tetap konsisten walau di-seed terpisah. */
const kodeUnik = (kode: string) => ((Number(kode.slice(-4)) * 137) % 499) + 1

function build() {
  const st = seedPaymentSettings()
  const orders = rawOrders(); const payments: Payment[] = []
  const pay = (o: Order, tahap: PaymentStage, inv: Invoice, status: Payment['status'], waktu: string, extra: Partial<Payment> = {}) => payments.push({
    id: `pay-${o.kode.slice(-4)}-${payments.length + 1}`, orderKode: o.kode, noInvoice: inv.no, tahap, nominal: inv.nominalDasar - inv.kodeUnik,
    accountId: tahap === 'dp' ? 'acc-qris' : 'acc-bca', bukti: { fileName: 'bukti-transfer.jpg', mime: 'image/jpeg' }, status, dibuat: waktu,
    ...(status === 'diterima' ? { nominalDiterima: inv.nominalDasar - inv.kodeUnik, diprosesPada: waktu, diprosesOleh: 'Admin FAKELAB' } : {}), ...extra,
  })
  orders.forEach((o, i) => {
    if (o.hargaFinal === null) return
    const d = o.tanggal.slice(0, 10)
    const inv = (tahap: PaymentStage, nominalDasar: number, n: number): Invoice => ({
      no: `INV-${d.slice(2, 4)}${d.slice(5, 7)}-${String(i * 2 + n).padStart(4, '0')}`, termin: tahap === 'lunas' ? 'lunas' : 'dp', tahap, nominalDasar,
      kodeUnik: kodeUnik(o.kode), dibuat: o.tanggal, jatuhTempo: at(d, 1), diperpanjang: 0,
    })
    if (o.kode === 'FL-261020-0004') {
      // Contoh termin DP: DP sudah diterima, pelunasan masih terbuka.
      const dp = inv('dp', dpAmount(o.hargaFinal, st), 1)
      pay(o, 'dp', dp, 'diterima', at(d, 1))
      o.tagihan = { ...inv('pelunasan', o.hargaFinal - dp.nominalDasar, 2), dibuat: at(d, 1), jatuhTempo: at(d, 8) }
      o.riwayat.find((r) => r.status === 'diproses')!.catatan = 'DP diverifikasi, produksi dimulai'
      return
    }
    o.tagihan = inv('lunas', o.hargaFinal, 1)
    if (o.diverifikasiPada) pay(o, 'lunas', o.tagihan, 'diterima', o.diverifikasiPada)
    if (o.status === 'menunggu_verifikasi') {
      pay(o, 'lunas', o.tagihan, 'ditolak', at(d, 0.5), { diprosesPada: at(d, 0.6), diprosesOleh: 'Admin FAKELAB', alasan: 'Nominal transfer kurang Rp 10.000' })
      pay(o, 'lunas', o.tagihan, 'menunggu', at(d, 1))
    }
    if (o.status === 'menunggu_pembayaran') o.tagihan.jatuhTempo = new Date(Date.now() + 20 * 3600000).toISOString()
    if (o.status === 'dibatalkan') o.riwayat[o.riwayat.length - 1].catatan = `Tagihan ${o.tagihan.no} kedaluwarsa (dibatalkan otomatis)`
  })
  return { orders, payments }
}

export const seedOrders = (): Order[] => build().orders
export const seedPayments = (): Payment[] => build().payments

export const seedExpenses = (): Expense[] => [
  { id: 'x1', tanggal: '2026-08-05', deskripsi: 'Tinta plastisol', jumlah: 1800000 },
  { id: 'x2', tanggal: '2026-09-02', deskripsi: 'Screen dan emulsi', jumlah: 950000 },
  { id: 'x3', tanggal: '2026-09-28', deskripsi: 'Listrik workshop', jumlah: 700000 },
  { id: 'x4', tanggal: '2026-10-10', deskripsi: 'Bahan Heavy Fleece', jumlah: 2400000 },
  { id: 'x5', tanggal: '2026-11-03', deskripsi: 'Gaji operator', jumlah: 3000000 },
]
