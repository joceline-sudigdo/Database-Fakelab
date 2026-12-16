export type Role = 'customer' | 'admin' | 'owner'
export type ProductCategory =
  | 'tshirt' | 'polo' | 'kemeja' | 'hoodie' | 'outerwear' | 'pants'
  | 'headwear' | 'totebag' | 'tumbler'
export type OrderStatus =
  | 'pending' | 'perlu_klarifikasi' | 'menunggu_pembayaran' | 'menunggu_verifikasi'
  | 'diproses' | 'dikirim' | 'selesai' | 'dibatalkan'
export type OrderMode = 'langsung_bayar' | 'mau_nawar'
export type ViewSide = 'front' | 'back'
export type PrintArea = 'front_chest' | 'left_chest' | 'back_a3' | 'left_sleeve'
export type PrintSize = 'A3' | 'A4' | 'A5' | 'LOGO'
/** ALL = produk tanpa ukuran (topi, totebag, tumbler). */
export type SizeKey = 'S' | 'M' | 'L' | 'XL' | '2XL' | '3XL' | 'ALL'

export interface User { id: string; nama: string; email: string; role: Role; aktif: boolean }

export interface Product {
  id: string; nama: string; kategori: ProductCategory; deskripsi: string
  hargaDasar: number; minimalOrder: number; estimasiProduksiHari: number
  gambar: string; modelUrl: string; stok: number; stokMinimum: number
}

/** `kategori` kosong/tidak diisi = berlaku untuk semua kategori. */
export interface Fabric { id: string; nama: string; tambahan: number; deskripsi: string; kategori?: ProductCategory[] }
export interface PrintTechnique { id: string; nama: string; tambahan: number; deskripsi: string; kategori?: ProductCategory[] }
export interface PrintSizeOption { id: PrintSize; label: string; cm: string; tambahan: number }
export interface DiscountTier { minQty: number; persen: number | null; catatan?: string }

export interface StoreSettings { biayaFilm: number; gratisFilmMinQty: number; minimalOrder: number }

export interface CustomizerConfig {
  productId: string
  side: ViewSide
  techniqueId: string
  printSize: PrintSize
  printArea: PrintArea
  fabricId: string
  fabricColor: string
  sizes: Record<SizeKey, number>
  artwork?: { fileName: string; mime: string; previewUrl?: string; renderable: boolean }
  artworkTransform: { x: number; y: number; scale: number }
}

export interface PriceEstimate {
  unitPrice: number; quantity: number; grossSubtotal: number
  discountPercent: number; vendorPabrik: boolean; filmFee: number
  estimatedTotal: number; belowMinimum: boolean
}

export interface CartItem { id: string; config: CustomizerConfig; estimate: PriceEstimate }

export interface PortfolioItem {
  id: string; judul: string; teknik: string; bahan: string; jumlah: number
  kategori: ProductCategory; warna: string; gambar?: string
}

export interface Address { nama: string; telepon: string; alamat: string; kota: string; kodePos: string }
// ── Modul pembayaran (pengganti payment gateway) ──────────────────────────────
/** lunas = bayar penuh sekali; dp = uang muka lalu pelunasan sebelum dikirim. */
export type PaymentTerm = 'lunas' | 'dp'
export type PaymentStage = 'lunas' | 'dp' | 'pelunasan'
export type PaymentMethod = 'bank' | 'qris' | 'ewallet'
export type PaymentStatus = 'menunggu' | 'diterima' | 'ditolak'

/** Rekening / kanal tujuan pembayaran yang dikelola owner. */
export interface PaymentAccount {
  id: string; metode: PaymentMethod; nama: string; nomor: string; atasNama: string; aktif: boolean
  /** Gambar QRIS statis milik mitra (data URL kecil). */
  gambar?: string
}
export interface PaymentSettings { batasBayarJam: number; dpPersen: number; minimalDp: number }

/** Tagihan aktif sebuah pesanan. Dibuat saat pesanan masuk "Menunggu Pembayaran". */
export interface Invoice {
  no: string; termin: PaymentTerm; tahap: PaymentStage
  /** Nominal tahap ini sebelum dikurangi kode unik. */
  nominalDasar: number; kodeUnik: number
  dibuat: string; jatuhTempo: string; diperpanjang: number
}
/** Satu kali percobaan pembayaran (satu bukti transfer). Riwayat tidak pernah dihapus. */
export interface Payment {
  id: string; orderKode: string; noInvoice: string; tahap: PaymentStage
  /** Nominal yang harus ditransfer (sudah dikurangi kode unik). */
  nominal: number; accountId: string
  bukti: { fileName: string; mime: string; dataUrl?: string }
  status: PaymentStatus; dibuat: string
  nominalDiterima?: number; diprosesPada?: string; diprosesOleh?: string; alasan?: string
}
export interface Refund { id: string; orderKode: string; jumlah: number; alasan: string; waktu: string; oleh: string }

export interface StatusEntry { status: OrderStatus; waktu: string; catatan?: string }
export interface Order {
  kode: string; userId: string; customerNama: string; tanggal: string
  mode: OrderMode; status: OrderStatus; items: CartItem[]; alamat: Address; catatan: string
  estimasiTotal: number; hargaFinal: number | null; catatanNego: string
  /** diverifikasiPada = pembayaran pertama (DP/lunas) diterima, syarat produksi.
   *  lunasPada = seluruh tagihan lunas, syarat dikirim/selesai. */
  tagihan?: Invoice; diverifikasiPada?: string; lunasPada?: string; riwayat: StatusEntry[]
}
export interface Expense { id: string; tanggal: string; deskripsi: string; jumlah: number }
export interface StockLog { id: string; productId: string; delta: number; catatan: string; waktu: string }
export interface UserRec extends User { password: string }
