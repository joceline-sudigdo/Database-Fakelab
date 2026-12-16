import { Router } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireRole } from '../middleware/auth'

const router = Router()
router.use(requireRole('owner'))

// ---- Expenses CRUD ----
const expenseSchema = z.object({
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus format YYYY-MM-DD'),
  deskripsi: z.string().trim().min(1).max(255),
  jumlah: z.number().int().positive(),
})

router.get('/expenses', async (_req, res, next) => {
  try {
    const rows = await prisma.expenses.findMany({ orderBy: { tanggal: 'desc' } })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/expenses', async (req, res, next) => {
  try {
    const body = expenseSchema.parse(req.body)
    const created = await prisma.expenses.create({
      data: {
        tanggal: new Date(body.tanggal),
        deskripsi: body.deskripsi,
        jumlah: body.jumlah,
        created_by: req.user!.id,
      },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/expenses/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = expenseSchema.partial().parse(req.body)
    const updated = await prisma.expenses.update({
      where: { id },
      data: {
        ...(body.tanggal ? { tanggal: new Date(body.tanggal) } : {}),
        ...(body.deskripsi ? { deskripsi: body.deskripsi } : {}),
        ...(body.jumlah ? { jumlah: body.jumlah } : {}),
      },
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/expenses/:id', async (req, res, next) => {
  try {
    await prisma.expenses.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Admins CRUD ----
router.get('/admins', async (_req, res, next) => {
  try {
    const admins = await prisma.users.findMany({
      where: { role: 'admin' },
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true, created_at: true },
      orderBy: { id: 'asc' },
    })
    res.json({ data: admins })
  } catch (err) {
    next(err)
  }
})

router.post('/admins', async (req, res, next) => {
  try {
    const body = z
      .object({
        nama: z.string().trim().min(1).max(100),
        email: z.string().trim().email().max(150),
        telepon: z.string().trim().max(20).optional().nullable(),
        password: z.string().min(6),
      })
      .parse(req.body)

    const email = body.email.toLowerCase()
    const existing = await prisma.users.findUnique({ where: { email } })
    if (existing) throw new AppError(409, 'EMAIL_EXISTS', 'Email sudah terdaftar.')

    const password_hash = await bcrypt.hash(body.password, 10)
    const created = await prisma.users.create({
      data: {
        nama: body.nama,
        email,
        telepon: body.telepon ?? null,
        password_hash,
        role: 'admin',
        aktif: true,
      },
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true, created_at: true },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/admins/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = z
      .object({
        nama: z.string().trim().min(1).max(100).optional(),
        aktif: z.boolean().optional(),
      })
      .parse(req.body)

    const target = await prisma.users.findUnique({ where: { id } })
    if (!target || target.role !== 'admin') {
      throw new AppError(404, 'ADMIN_NOT_FOUND', 'Akun admin tidak ditemukan.')
    }

    const updated = await prisma.users.update({
      where: { id },
      data: body,
      select: { id: true, nama: true, email: true, telepon: true, role: true, aktif: true, created_at: true },
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

// ---- Reports (memakai view v_sales_recap) ----
interface SalesRecapRow {
  bulan: Date
  kategori: string
  jumlah_pesanan: bigint
  jumlah_unit: bigint
  omzet_estimasi: bigint
}

router.get('/reports', async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : null

    const salesRecap = await prisma.$queryRaw<SalesRecapRow[]>`
      SELECT bulan, kategori, jumlah_pesanan, jumlah_unit, omzet_estimasi
      FROM v_sales_recap
      WHERE (${from}::date IS NULL OR bulan >= date_trunc('month', ${from}::date)::date)
        AND (${to}::date IS NULL OR bulan <= date_trunc('month', ${to}::date)::date)
      ORDER BY bulan ASC, kategori ASC
    `

    const expenses = await prisma.expenses.findMany({
      where: {
        ...(from || to
          ? {
              tanggal: {
                ...(from ? { gte: new Date(from) } : {}),
                ...(to ? { lte: new Date(to) } : {}),
              },
            }
          : {}),
      },
      orderBy: { tanggal: 'desc' },
    })

    const recap = salesRecap.map((r) => ({
      bulan: r.bulan.toISOString().slice(0, 10),
      kategori: r.kategori,
      jumlah_pesanan: Number(r.jumlah_pesanan),
      jumlah_unit: Number(r.jumlah_unit),
      omzet_estimasi: Number(r.omzet_estimasi),
    }))

    const total_omzet = recap.reduce((s, r) => s + r.omzet_estimasi, 0)
    const total_pengeluaran = expenses.reduce((s, e) => s + e.jumlah, 0)

    res.json({
      data: {
        summary: {
          total_omzet,
          total_pengeluaran,
          laba_bersih: total_omzet - total_pengeluaran,
        },
        sales_recap: recap,
        expenses,
      },
    })
  } catch (err) {
    next(err)
  }
})

// ---- Cashflow Harian (memakai view v_cash_daily: payments diterima, refunds, expenses) ----
router.get('/cashflow', async (req, res, next) => {
  try {
    const from = typeof req.query.from === 'string' && req.query.from ? req.query.from : null
    const to = typeof req.query.to === 'string' && req.query.to ? req.query.to : null

    const rows = await prisma.$queryRaw<
      Array<{ tanggal: Date; kas_masuk: bigint; refund: bigint; pengeluaran: bigint }>
    >`
      SELECT tanggal, kas_masuk, refund, pengeluaran
      FROM v_cash_daily
      WHERE (${from}::date IS NULL OR tanggal >= ${from}::date)
        AND (${to}::date IS NULL OR tanggal <= ${to}::date)
      ORDER BY tanggal ASC
    `

    const daily = rows.map((r) => ({
      tanggal: r.tanggal.toISOString().slice(0, 10),
      kas_masuk: Number(r.kas_masuk),
      refund: Number(r.refund),
      pengeluaran: Number(r.pengeluaran),
      net: Number(r.kas_masuk) - Number(r.refund) - Number(r.pengeluaran),
    }))

    const total_kas_masuk = daily.reduce((s, d) => s + d.kas_masuk, 0)
    const total_refund = daily.reduce((s, d) => s + d.refund, 0)
    const total_pengeluaran = daily.reduce((s, d) => s + d.pengeluaran, 0)

    res.json({
      data: {
        summary: {
          total_kas_masuk,
          total_refund,
          total_pengeluaran,
          kas_bersih: total_kas_masuk - total_refund - total_pengeluaran,
        },
        daily,
      },
    })
  } catch (err) {
    next(err)
  }
})

// ---- HPP Bahan per Pesanan (memakai view v_order_material_cost) ----
router.get('/order-costs', async (_req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ order_id: number; kode: string; status: string; total_order: number; hpp_bahan: bigint }>
    >`
      SELECT c.order_id, o.kode, o.status::text AS status,
             COALESCE(o.harga_final, o.estimasi_total) AS total_order,
             c.hpp_bahan
      FROM v_order_material_cost c
      JOIN orders o ON o.id = c.order_id
      ORDER BY o.created_at DESC
      LIMIT 100
    `
    res.json({
      data: rows.map((r) => {
        const hpp = Number(r.hpp_bahan)
        const total = Number(r.total_order)
        return {
          order_id: r.order_id,
          kode: r.kode,
          status: r.status,
          total_order: total,
          hpp_bahan: hpp,
          margin_kotor: total - hpp,
        }
      }),
    })
  } catch (err) {
    next(err)
  }
})

export default router
