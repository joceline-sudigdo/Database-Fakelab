import { Router } from 'express'
import { z } from 'zod'
import { payment_method, payment_status } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireRole } from '../middleware/auth'

const router = Router()
router.use(requireRole('admin', 'owner'))

// ---- Daftar & Antrean Pembayaran ----
router.get('/payments', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? (req.query.status as payment_status) : undefined
    const rows = await prisma.payments.findMany({
      where: status ? { status } : undefined,
      include: {
        payment_accounts: true,
        users: { select: { id: true, nama: true } },
        invoices: {
          include: {
            orders: {
              select: {
                id: true,
                kode: true,
                status: true,
                users: { select: { id: true, nama: true, email: true } },
              },
            },
          },
        },
      },
      orderBy: { diajukan_pada: 'desc' },
      take: 200,
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.get('/payments/queue', async (_req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<
      Array<{
        payment_id: number
        invoice_no: string
        tahap: string
        order_kode: string
        pelanggan: string
        nominal_tagihan: number
        kanal: string
        bukti_url: string
        diajukan_pada: Date
      }>
    >`
      SELECT payment_id, invoice_no, tahap, order_kode, pelanggan, nominal_tagihan, kanal, bukti_url, diajukan_pada
      FROM v_payment_queue
      ORDER BY diajukan_pada ASC
    `
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.get('/payments/receivables', async (_req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<
      Array<{
        order_id: number
        kode: string
        status: string
        total: number
        total_diterima: bigint
        sisa: bigint
        invoice_no: string | null
        jatuh_tempo: Date | null
        terlambat: boolean
      }>
    >`
      SELECT order_id, kode, status, total, total_diterima, sisa, invoice_no, jatuh_tempo, terlambat
      FROM v_receivables
      ORDER BY terlambat DESC, jatuh_tempo ASC NULLS LAST
    `
    res.json({
      data: rows.map((r) => ({
        ...r,
        total: Number(r.total),
        total_diterima: Number(r.total_diterima),
        sisa: Number(r.sisa),
      })),
    })
  } catch (err) {
    next(err)
  }
})

// ---- Perpanjang & Kedaluwarsa Tagihan ----
router.post('/invoices/:no/extend', async (req, res, next) => {
  try {
    const body = z.object({ jam: z.union([z.literal(6), z.literal(24), z.literal(48)]) }).parse(req.body)
    const no = String(req.params.no)

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(req.user!.id)}, true)`
      await tx.$executeRaw`SELECT fn_extend_invoice(${no}::varchar, ${body.jam}::int)`
    })

    const updated = await prisma.invoices.findUnique({ where: { no } })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.post('/invoices/expire', async (req, res, next) => {
  try {
    const rows = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(req.user!.id)}, true)`
      return tx.$queryRaw<Array<{ expired_count: number }>>`SELECT fn_expire_invoices() AS expired_count`
    })
    res.json({ data: { expired_count: Number(rows[0]?.expired_count ?? 0) } })
  } catch (err) {
    next(err)
  }
})

// ---- Refunds ----
router.get('/orders/:kode/refunds', async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({ where: { kode: String(req.params.kode) } })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')
    const refunds = await prisma.refunds.findMany({
      where: { order_id: order.id },
      include: { users: { select: { id: true, nama: true } } },
      orderBy: { waktu: 'desc' },
    })
    res.json({ data: refunds })
  } catch (err) {
    next(err)
  }
})

router.post('/orders/:kode/refunds', async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({ where: { kode: String(req.params.kode) } })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')

    const body = z
      .object({
        jumlah: z.number().int().positive(),
        alasan: z.string().trim().min(1, 'Alasan refund wajib diisi'),
        tujuan: z.string().trim().min(1, 'Rekening/tujuan refund wajib diisi').max(150),
      })
      .parse(req.body)

    const created = await prisma.refunds.create({
      data: {
        order_id: order.id,
        jumlah: body.jumlah,
        alasan: body.alasan,
        tujuan: body.tujuan,
        dibuat_oleh: req.user!.id,
      },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

// ---- Payment Accounts CRUD (Bank, QRIS, E-Wallet) ----
const paymentAccountSchema = z.object({
  metode: z.nativeEnum(payment_method),
  nama: z.string().trim().min(1).max(60),
  nomor: z.string().trim().max(40).optional().nullable(),
  atas_nama: z.string().trim().max(100).optional().nullable(),
  gambar_url: z.string().trim().max(255).optional().nullable(),
  qris_payload: z.string().trim().max(512).optional().nullable(),
  aktif: z.boolean().default(true),
  urutan: z.number().int().default(0),
})

router.get('/payment-accounts', async (_req, res, next) => {
  try {
    const rows = await prisma.payment_accounts.findMany({
      orderBy: [{ urutan: 'asc' }, { id: 'asc' }],
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/payment-accounts', async (req, res, next) => {
  try {
    const body = paymentAccountSchema.parse(req.body)
    if (body.qris_payload) {
      // Validasi payload QRIS lewat fungsi PostgreSQL fn_qris_dynamic (test nominal 1000)
      await prisma.$queryRaw`SELECT fn_qris_dynamic(${body.qris_payload}::text, 1000::int)`
    }
    const created = await prisma.payment_accounts.create({ data: body })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/payment-accounts/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = paymentAccountSchema.partial().parse(req.body)
    if (body.qris_payload) {
      await prisma.$queryRaw`SELECT fn_qris_dynamic(${body.qris_payload}::text, 1000::int)`
    }
    const updated = await prisma.payment_accounts.update({ where: { id }, data: body })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/payment-accounts/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const usedCount = await prisma.payments.count({ where: { account_id: id } })
    if (usedCount > 0) {
      throw new AppError(
        409,
        'ACCOUNT_IN_USE',
        'Kanal pembayaran sudah memiliki riwayat transaksi. Nonaktifkan saja (aktif = false).',
      )
    }
    await prisma.payment_accounts.delete({ where: { id } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

export default router
