import { order_mode, order_status, payment_status, print_area, view_side } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { calculatePrice, type ApiSizeKey } from '../lib/pricing'
import { generateOrderCode } from '../lib/orderCode'
import { fromPrismaSize, toPrismaSize } from '../lib/sizeKey'
import type { AuthUser } from '../middleware/auth'

export const VALID_TRANSITIONS: Record<order_status, order_status[]> = {
  pending: ['perlu_klarifikasi', 'menunggu_pembayaran', 'dibatalkan'],
  perlu_klarifikasi: ['pending', 'menunggu_pembayaran', 'dibatalkan'],
  menunggu_pembayaran: ['menunggu_verifikasi', 'dibatalkan'],
  menunggu_verifikasi: ['diproses', 'menunggu_pembayaran', 'dibatalkan'],
  diproses: ['dikirim', 'dibatalkan'],
  dikirim: ['selesai'],
  selesai: [],
  dibatalkan: [],
}

export interface CreateOrderItemInput {
  product_id: number
  fabric_id: number
  technique_id: number
  print_size_kode: string
  print_area: print_area
  side?: view_side
  warna_kain: string
  artwork_url?: string | null
  artwork_transform?: { x: number; y: number; scale: number }
  sizes: Partial<Record<ApiSizeKey, number>>
}

export interface CreateOrderInput {
  mode: order_mode
  catatan?: string
  penerima_nama: string
  penerima_telepon: string
  alamat: string
  kota: string
  kode_pos: string
  bahan_khusus?: boolean
  items: CreateOrderItemInput[]
}

export async function getStoreSettingsMap() {
  const rows = await prisma.store_settings.findMany()
  const map = new Map(rows.map((r) => [r.key, r.value]))
  return {
    biaya_film: Number(map.get('biaya_film') ?? 150000),
    gratis_film_min_qty: Number(map.get('gratis_film_min_qty') ?? 24),
    minimal_order: Number(map.get('minimal_order') ?? 12),
    batas_bayar_jam: Number(map.get('batas_bayar_jam') ?? 24),
    dp_persen: Number(map.get('dp_persen') ?? 50),
    minimal_dp: Number(map.get('minimal_dp') ?? 1000000),
    pelunasan_hari: Number(map.get('pelunasan_hari') ?? 7),
    kode_unik_maks: Number(map.get('kode_unik_maks') ?? 499),
    maks_perpanjang: Number(map.get('maks_perpanjang') ?? 3),
    mode_cek_stok: map.get('mode_cek_stok') ?? 'peringatan',
  }
}

export async function getQuote(input: {
  product_id: number
  fabric_id: number
  technique_id: number
  print_size_kode: string
  sizes: Partial<Record<ApiSizeKey, number>>
}) {
  const [product, fabric, technique, printSize, tiers, settings] = await Promise.all([
    prisma.products.findUnique({ where: { id: input.product_id } }),
    prisma.fabrics.findUnique({ where: { id: input.fabric_id } }),
    prisma.print_techniques.findUnique({ where: { id: input.technique_id } }),
    prisma.print_sizes.findUnique({ where: { kode: input.print_size_kode } }),
    prisma.discount_tiers.findMany({ orderBy: { min_qty: 'asc' } }),
    getStoreSettingsMap(),
  ])

  if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan.')
  if (!fabric) throw new AppError(404, 'FABRIC_NOT_FOUND', 'Bahan tidak ditemukan.')
  if (!technique) throw new AppError(404, 'TECHNIQUE_NOT_FOUND', 'Teknik cetak tidak ditemukan.')
  if (!printSize) throw new AppError(404, 'PRINT_SIZE_NOT_FOUND', 'Ukuran cetak tidak ditemukan.')

  const estimate = calculatePrice({
    harga_dasar: product.harga_dasar,
    minimal_order_produk: product.minimal_order,
    tambahan_bahan: fabric.tambahan,
    tambahan_teknik: technique.tambahan,
    tambahan_ukuran_cetak: printSize.tambahan,
    sizes: input.sizes,
    tiers: tiers.map((t) => ({
      min_qty: t.min_qty,
      persen: t.persen === null ? null : Number(t.persen),
      catatan: t.catatan,
    })),
    settings,
  })

  return {
    ...estimate,
    snapshot: {
      product: { id: product.id, nama: product.nama, harga_dasar: product.harga_dasar, minimal_order: product.minimal_order },
      fabric: { id: fabric.id, nama: fabric.nama, tambahan: fabric.tambahan },
      technique: { id: technique.id, nama: technique.nama, tambahan: technique.tambahan },
      print_size: { kode: printSize.kode, label: printSize.label, tambahan: printSize.tambahan },
      settings,
    },
  }
}

export const orderInclude = {
  users: { select: { id: true, nama: true, email: true, telepon: true } },
  order_items: {
    include: {
      products: { select: { id: true, nama: true, category_id: true, gambar_url: true } },
      fabrics: { select: { id: true, nama: true } },
      print_techniques: { select: { id: true, nama: true } },
      print_sizes: true,
      order_item_sizes: true,
    },
  },
  order_status_history: { orderBy: { waktu: 'asc' as const } },
  invoices: {
    include: {
      payments: {
        include: { payment_accounts: true },
        orderBy: { diajukan_pada: 'desc' as const },
      },
    },
    orderBy: { dibuat_pada: 'desc' as const },
  },
  refunds: { orderBy: { waktu: 'desc' as const } },
}

export function formatOrderResponse(order: Awaited<ReturnType<typeof findOrderRaw>>) {
  if (!order) return null
  return {
    ...order,
    order_items: order.order_items.map((item) => ({
      ...item,
      discount_percent: Number(item.discount_percent),
      sizes: Object.fromEntries(item.order_item_sizes.map((s) => [fromPrismaSize(s.size), s.qty])),
    })),
  }
}

async function findOrderRaw(kode: string) {
  return prisma.orders.findUnique({ where: { kode }, include: orderInclude })
}

export async function createOrder(user: AuthUser, input: CreateOrderInput) {
  if (!input.items.length) {
    throw new AppError(400, 'EMPTY_CART', 'Keranjang kosong.')
  }

  const calculatedItems = await Promise.all(
    input.items.map(async (item) => {
      const quote = await getQuote({
        product_id: item.product_id,
        fabric_id: item.fabric_id,
        technique_id: item.technique_id,
        print_size_kode: item.print_size_kode,
        sizes: item.sizes,
      })
      if (quote.below_minimum) {
        throw new AppError(422, 'BELOW_MINIMUM_ORDER', `Jumlah pesanan minimal ${quote.minimal_order} pcs.`)
      }
      if (input.mode === 'langsung_bayar' && quote.vendor_pabrik) {
        throw new AppError(422, 'VENDOR_PABRIK_REQUIRES_NEGO', 'Pesanan Vendor Pabrik harus melalui mode Mau Nawar.')
      }
      return { item, quote }
    }),
  )

  const estimasi_total = calculatedItems.reduce((sum, x) => sum + x.quote.estimated_total, 0)
  const isDirect = input.mode === 'langsung_bayar'
  const initialStatus: order_status = isDirect ? 'menunggu_pembayaran' : 'pending'
  const kode = generateOrderCode()

  const createdId = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`

    const order = await tx.orders.create({
      data: {
        kode,
        user_id: user.id,
        mode: input.mode,
        status: initialStatus,
        catatan: input.catatan ?? null,
        estimasi_total,
        harga_final: isDirect ? estimasi_total : null,
        penerima_nama: input.penerima_nama,
        penerima_telepon: input.penerima_telepon,
        alamat: input.alamat,
        kota: input.kota,
        kode_pos: input.kode_pos,
        bahan_khusus: input.bahan_khusus ?? false,
      },
    })

    for (const { item, quote } of calculatedItems) {
      const orderItem = await tx.order_items.create({
        data: {
          order_id: order.id,
          product_id: item.product_id,
          fabric_id: item.fabric_id,
          technique_id: item.technique_id,
          print_size_kode: item.print_size_kode,
          print_area: item.print_area,
          side: item.side ?? 'front',
          warna_kain: item.warna_kain,
          artwork_url: item.artwork_url ?? null,
          artwork_transform: item.artwork_transform ?? { x: 0, y: 0, scale: 1 },
          unit_price: quote.unit_price,
          quantity: quote.quantity,
          discount_percent: quote.discount_percent,
          film_fee: quote.film_fee,
          subtotal: quote.estimated_total,
          price_snapshot: quote.snapshot,
        },
      })

      const sizeEntries = (Object.entries(item.sizes) as [ApiSizeKey, number | undefined][]).filter(
        ([, qty]) => typeof qty === 'number' && qty > 0,
      )
      for (const [sizeKey, qty] of sizeEntries) {
        await tx.order_item_sizes.create({
          data: {
            order_item_id: orderItem.id,
            size: toPrismaSize(sizeKey),
            qty: Math.floor(qty!),
          },
        })
      }
    }

    return order.kode
  })

  const full = await findOrderRaw(createdId)
  return formatOrderResponse(full)
}

export async function updateOrderStatus(kode: string, nextStatus: order_status, user: AuthUser, catatan?: string) {
  const existing = await prisma.orders.findUnique({ where: { kode } })
  if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')

  if (existing.status === nextStatus) {
    throw new AppError(422, 'INVALID_STATUS_TRANSITION', 'Status pesanan sudah sama.')
  }
  const allowed = VALID_TRANSITIONS[existing.status] ?? []
  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      422,
      'INVALID_STATUS_TRANSITION',
      `Transisi status dari "${existing.status}" ke "${nextStatus}" tidak diizinkan.`,
    )
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`
    await tx.$executeRaw`SELECT set_config('app.status_note', ${catatan ?? ''}, true)`
    await tx.orders.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(nextStatus === 'perlu_klarifikasi' && catatan ? { catatan_nego: catatan } : {}),
      },
    })
  })

  const updated = await findOrderRaw(kode)
  return formatOrderResponse(updated)
}

export async function setOrderFinalPrice(kode: string, harga_final: number, catatan_nego: string | undefined, user: AuthUser) {
  const existing = await prisma.orders.findUnique({ where: { kode } })
  if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')

  if (existing.mode !== 'mau_nawar') {
    throw new AppError(422, 'NOT_NEGOTIABLE', 'Harga final hanya dapat diatur untuk pesanan Mau Nawar.')
  }
  if (!['pending', 'perlu_klarifikasi', 'menunggu_pembayaran'].includes(existing.status)) {
    throw new AppError(422, 'INVALID_STATUS', 'Harga final tidak dapat diubah pada status ini.')
  }

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`
    await tx.$executeRaw`SELECT set_config('app.status_note', ${'Harga final ditetapkan admin'}, true)`
    await tx.orders.update({
      where: { id: existing.id },
      data: {
        harga_final,
        catatan_nego: catatan_nego ?? existing.catatan_nego,
        status: 'menunggu_pembayaran',
      },
    })
  })

  const updated = await findOrderRaw(kode)
  return formatOrderResponse(updated)
}

export async function uploadPaymentProof(
  kode: string,
  user: AuthUser,
  file: { file_url: string; file_name: string; mime: string },
  accountId?: number,
) {
  const existing = await prisma.orders.findUnique({ where: { kode } })
  if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
  if (user.role === 'customer' && existing.user_id !== user.id) {
    throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin mengunggah bukti untuk pesanan ini.')
  }
  if (existing.harga_final === null) {
    throw new AppError(422, 'FINAL_PRICE_NOT_SET', 'Harga final belum ditetapkan.')
  }

  const openInvoice = await prisma.invoices.findFirst({
    where: { order_id: existing.id, status: 'terbuka' },
    orderBy: { dibuat_pada: 'desc' },
  })
  if (!openInvoice) {
    throw new AppError(422, 'NO_OPEN_INVOICE', 'Tidak ada tagihan terbuka untuk pesanan ini.')
  }

  const account = accountId
    ? await prisma.payment_accounts.findFirst({ where: { id: accountId, aktif: true } })
    : await prisma.payment_accounts.findFirst({ where: { aktif: true }, orderBy: { urutan: 'asc' } })
  if (!account) {
    throw new AppError(422, 'PAYMENT_ACCOUNT_NOT_FOUND', 'Kanal pembayaran aktif tidak ditemukan.')
  }

  const payment = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`
    await tx.$executeRaw`SELECT set_config('app.status_note', ${'Bukti pembayaran diunggah'}, true)`

    // Trigger payments_after_insert otomatis mengubah status order ke menunggu_verifikasi
    return tx.payments.create({
      data: {
        invoice_id: openInvoice.id,
        account_id: account.id,
        bukti_url: file.file_url,
        bukti_nama: file.file_name,
        bukti_mime: file.mime,
        status: 'menunggu',
      },
    })
  })

  const order = await findOrderRaw(kode)
  return { payment, proof: payment, order: formatOrderResponse(order) }
}

export async function verifyPaymentProof(
  paymentId: number,
  status: payment_status,
  alasan: string | undefined,
  user: AuthUser,
  options?: { nominal_diterima?: number; paksa?: boolean; catatan?: string },
) {
  if (status !== 'diterima' && status !== 'ditolak') {
    throw new AppError(400, 'VALIDATION_ERROR', 'Status verifikasi harus "diterima" atau "ditolak".')
  }
  if (status === 'ditolak' && !alasan?.trim()) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Alasan penolakan wajib diisi jika bukti ditolak.')
  }

  const payment = await prisma.payments.findUnique({
    where: { id: paymentId },
    include: { invoices: { include: { orders: true } } },
  })
  if (!payment) throw new AppError(404, 'PAYMENT_NOT_FOUND', 'Data pembayaran tidak ditemukan.')

  const note = status === 'diterima' ? 'Pembayaran diverifikasi' : `Bukti ditolak: ${alasan!.trim()}`

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`
    await tx.$executeRaw`SELECT set_config('app.status_note', ${note}, true)`

    if (status === 'diterima') {
      const expectedNominal =
        payment.invoices.nominal_tagihan ?? payment.invoices.nominal_dasar - payment.invoices.kode_unik
      const nominal = options?.nominal_diterima ?? expectedNominal
      await tx.$executeRaw`SELECT fn_verify_payment(${paymentId}::int, ${nominal}::int, ${Boolean(options?.paksa)}::boolean, ${options?.catatan ?? null}::text)`
    } else {
      await tx.$executeRaw`SELECT fn_reject_payment(${paymentId}::int, ${alasan!.trim()}::text)`
    }
  })

  const order = await findOrderRaw(payment.invoices.orders.kode)
  return formatOrderResponse(order)
}
