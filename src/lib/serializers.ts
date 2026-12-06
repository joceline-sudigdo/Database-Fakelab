import type {
  Fabric as PrismaFabric,
  Order as PrismaOrder,
  OrderItem as PrismaOrderItem,
  OrderStatusHistory as PrismaOrderStatusHistory,
  PaymentProof as PrismaPaymentProof,
  PortfolioItem as PrismaPortfolioItem,
  PrintTechnique as PrismaPrintTechnique,
  Product as PrismaProduct,
  StockLog as PrismaStockLog,
} from '@prisma/client'
import type {
  CartItem,
  CustomizerConfig,
  Fabric,
  Order,
  OrderMode,
  OrderStatus,
  PaymentProof,
  PortfolioItem,
  PriceEstimate,
  PrintTechnique,
  Product,
  ProductCategory,
  StockLog,
} from '@/types'

export type OrderWithRelations = PrismaOrder & {
  items: PrismaOrderItem[]
  riwayat: PrismaOrderStatusHistory[]
  bukti: PrismaPaymentProof | null
}

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

export function serializeProduct(p: PrismaProduct): Product {
  return { ...p, kategori: p.kategori as ProductCategory }
}

export function serializeFabric(f: PrismaFabric): Fabric {
  return {
    id: f.id,
    nama: f.nama,
    tambahan: f.tambahan,
    deskripsi: f.deskripsi,
    kategori: f.kategoriJson ? parseJson<ProductCategory[]>(f.kategoriJson, []) : undefined,
  }
}

export function serializeTechnique(t: PrismaPrintTechnique): PrintTechnique {
  return {
    id: t.id,
    nama: t.nama,
    tambahan: t.tambahan,
    deskripsi: t.deskripsi,
    kategori: t.kategoriJson ? parseJson<ProductCategory[]>(t.kategoriJson, []) : undefined,
  }
}

export function serializePortfolio(p: PrismaPortfolioItem): PortfolioItem {
  return {
    id: p.id,
    judul: p.judul,
    teknik: p.teknik,
    bahan: p.bahan,
    jumlah: p.jumlah,
    kategori: p.kategori as ProductCategory,
    warna: p.warna,
    gambar: p.gambar ?? undefined,
  }
}

export function serializeStockLog(l: PrismaStockLog): StockLog {
  return {
    id: l.id,
    productId: l.productId,
    delta: l.delta,
    catatan: l.catatan,
    waktu: l.waktu.toISOString(),
  }
}

export function serializeOrder(o: OrderWithRelations): Order {
  const items: CartItem[] = o.items.map((item) => ({
    id: item.id,
    config: parseJson<CustomizerConfig>(item.configJson, {} as CustomizerConfig),
    estimate: parseJson<PriceEstimate>(item.estimateJson, {} as PriceEstimate),
  }))

  const bukti: PaymentProof | undefined = o.bukti
    ? {
        fileName: o.bukti.fileName,
        mime: o.bukti.mime,
        uploadedAt: o.bukti.uploadedAt.toISOString(),
        dataUrl: o.bukti.dataUrl ?? undefined,
        status: o.bukti.status as PaymentProof['status'],
        alasan: o.bukti.alasan ?? undefined,
      }
    : undefined

  return {
    kode: o.kode,
    userId: o.userId,
    customerNama: o.customerNama,
    tanggal: o.tanggal.toISOString(),
    mode: o.mode as OrderMode,
    status: o.status as OrderStatus,
    items,
    alamat: {
      nama: o.alamatNama,
      telepon: o.alamatTelepon,
      alamat: o.alamatJalan,
      kota: o.alamatKota,
      kodePos: o.alamatKodePos,
    },
    catatan: o.catatan,
    estimasiTotal: o.estimasiTotal,
    hargaFinal: o.hargaFinal,
    catatanNego: o.catatanNego,
    bukti,
    diverifikasiPada: o.diverifikasiPada ? o.diverifikasiPada.toISOString() : undefined,
    riwayat: o.riwayat
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((r) => ({
        status: r.status as OrderStatus,
        waktu: r.waktu.toISOString(),
        catatan: r.catatan ?? undefined,
      })),
  }
}
