import { Router } from 'express'
import { z } from 'zod'
import { order_mode, print_area, view_side } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireAuth } from '../middleware/auth'
import { paymentUpload } from '../middleware/upload'
import { createOrder, formatOrderResponse, orderInclude, uploadPaymentProof } from '../services/orders.service'

const router = Router()

const sizesSchema = z.object({
  S: z.number().int().min(0).optional(),
  M: z.number().int().min(0).optional(),
  L: z.number().int().min(0).optional(),
  XL: z.number().int().min(0).optional(),
  '2XL': z.number().int().min(0).optional(),
  '3XL': z.number().int().min(0).optional(),
  ALL: z.number().int().min(0).optional(),
})

const createOrderSchema = z.object({
  mode: z.nativeEnum(order_mode),
  catatan: z.string().optional(),
  penerima_nama: z.string().trim().min(1).max(100),
  penerima_telepon: z.string().trim().min(6).max(20),
  alamat: z.string().trim().min(3),
  kota: z.string().trim().min(1).max(60),
  kode_pos: z.string().trim().regex(/^\d{5}$/, 'Kode pos harus 5 angka'),
  bahan_khusus: z.boolean().optional(),
  items: z
    .array(
      z.object({
        product_id: z.number().int().positive(),
        fabric_id: z.number().int().positive(),
        technique_id: z.number().int().positive(),
        print_size_kode: z.string().min(1),
        print_area: z.nativeEnum(print_area),
        side: z.nativeEnum(view_side).optional().default('front'),
        warna_kain: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Warna kain harus format #RRGGBB'),
        artwork_url: z.string().max(255).optional().nullable(),
        artwork_transform: z
          .object({ x: z.number(), y: z.number(), scale: z.number() })
          .optional(),
        sizes: sizesSchema,
      }),
    )
    .min(1, 'Minimal 1 item di keranjang'),
})

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const body = createOrderSchema.parse(req.body)
    const order = await createOrder(req.user!, body)
    res.status(201).json({ data: order })
  } catch (err) {
    next(err)
  }
})

router.get('/mine', requireAuth, async (req, res, next) => {
  try {
    const orders = await prisma.orders.findMany({
      where: { user_id: req.user!.id },
      include: orderInclude,
      orderBy: { created_at: 'desc' },
    })
    res.json({ data: orders.map(formatOrderResponse) })
  } catch (err) {
    next(err)
  }
})

router.get('/:kode', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({
      where: { kode: String(req.params.kode) },
      include: orderInclude,
    })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
    if (req.user!.role === 'customer' && order.user_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin melihat pesanan ini.')
    }
    res.json({ data: formatOrderResponse(order) })
  } catch (err) {
    next(err)
  }
})

router.post('/:kode/payment-proof', requireAuth, paymentUpload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError(400, 'FILE_REQUIRED', 'File bukti pembayaran (JPG, PNG, atau PDF) wajib diunggah.')
    }
    const rawAccountId = req.body?.account_id !== undefined ? Number(req.body.account_id) : undefined
    const accountId = rawAccountId && Number.isInteger(rawAccountId) && rawAccountId > 0 ? rawAccountId : undefined
    const result = await uploadPaymentProof(
      String(req.params.kode),
      req.user!,
      {
        file_url: `/uploads/${req.file.filename}`,
        file_name: req.file.originalname,
        mime: req.file.mimetype,
      },
      accountId,
    )
    res.status(201).json({ data: result })
  } catch (err) {
    next(err)
  }
})

// ---- Pembayaran Pelanggan & QRIS Dinamis ----
router.get('/:kode/payment-summary', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({
      where: { kode: String(req.params.kode) },
      include: {
        invoices: {
          include: {
            payments: {
              include: { payment_accounts: true },
              orderBy: { diajukan_pada: 'desc' },
            },
          },
          orderBy: { dibuat_pada: 'desc' },
        },
        refunds: { orderBy: { waktu: 'desc' } },
      },
    })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
    if (req.user!.role === 'customer' && order.user_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin melihat pembayaran pesanan ini.')
    }

    const [summaryRows, accounts] = await Promise.all([
      prisma.$queryRaw<
        Array<{
          order_id: number
          kode: string
          total: number
          total_diterima: bigint
          total_refund: bigint
          sisa: bigint
          status_bayar: string
        }>
      >`SELECT order_id, kode, total, total_diterima, total_refund, sisa, status_bayar FROM v_order_payment WHERE order_id = ${order.id}`,
      prisma.payment_accounts.findMany({
        where: { aktif: true },
        orderBy: [{ urutan: 'asc' }, { id: 'asc' }],
      }),
    ])

    const summary = summaryRows[0]
    res.json({
      data: {
        summary: summary
          ? {
              order_id: summary.order_id,
              kode: summary.kode,
              total: Number(summary.total),
              total_diterima: Number(summary.total_diterima),
              total_refund: Number(summary.total_refund),
              sisa: Number(summary.sisa),
              status_bayar: summary.status_bayar,
            }
          : null,
        invoices: order.invoices,
        refunds: order.refunds,
        accounts: accounts.map((a) => ({
          id: a.id,
          metode: a.metode,
          nama: a.nama,
          nomor: a.nomor,
          atas_nama: a.atas_nama,
          gambar_url: a.gambar_url,
          has_dynamic_qris: Boolean(a.qris_payload),
          urutan: a.urutan,
        })),
      },
    })
  } catch (err) {
    next(err)
  }
})

router.patch('/:kode/payment-term', requireAuth, async (req, res, next) => {
  try {
    const body = z.object({ termin: z.enum(['penuh', 'dp']) }).parse(req.body)
    const order = await prisma.orders.findUnique({ where: { kode: String(req.params.kode) } })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
    if (req.user!.role === 'customer' && order.user_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin mengubah termin pesanan ini.')
    }

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(req.user!.id)}, true)`
      await tx.$executeRaw`SELECT fn_change_term(${order.id}::int, ${body.termin}::invoice_stage)`
    })

    const updated = await prisma.orders.findUnique({ where: { id: order.id }, include: orderInclude })
    res.json({ data: formatOrderResponse(updated) })
  } catch (err) {
    next(err)
  }
})

router.get('/:kode/qris', requireAuth, async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({ where: { kode: String(req.params.kode) } })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
    if (req.user!.role === 'customer' && order.user_id !== req.user!.id) {
      throw new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki izin mengakses QRIS pesanan ini.')
    }

    const openInvoice = await prisma.invoices.findFirst({
      where: { order_id: order.id, status: 'terbuka' },
      orderBy: { dibuat_pada: 'desc' },
    })
    if (!openInvoice) {
      throw new AppError(422, 'NO_OPEN_INVOICE', 'Tidak ada tagihan terbuka untuk pesanan ini.')
    }

    const rawAccountId = req.query.account_id ? Number(req.query.account_id) : undefined
    const account = rawAccountId
      ? await prisma.payment_accounts.findFirst({ where: { id: rawAccountId, aktif: true, metode: 'qris' } })
      : await prisma.payment_accounts.findFirst({
          where: { aktif: true, metode: 'qris' },
          orderBy: [{ urutan: 'asc' }, { id: 'asc' }],
        })
    if (!account) {
      throw new AppError(404, 'QRIS_ACCOUNT_NOT_FOUND', 'Kanal QRIS aktif tidak ditemukan.')
    }

    const rows = await prisma.$queryRaw<Array<{ qris: string | null }>>`
      SELECT fn_invoice_qris(${openInvoice.id}::int, ${account.id}::int) AS qris
    `
    const payload = rows[0]?.qris ?? null

    res.json({
      data: {
        invoice_id: openInvoice.id,
        invoice_no: openInvoice.no,
        tahap: openInvoice.tahap,
        nominal_tagihan: openInvoice.nominal_tagihan ?? openInvoice.nominal_dasar - openInvoice.kode_unik,
        jatuh_tempo: openInvoice.jatuh_tempo,
        account: {
          id: account.id,
          nama: account.nama,
          gambar_url: account.gambar_url,
        },
        qris_payload: payload,
        is_dynamic: Boolean(payload),
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
