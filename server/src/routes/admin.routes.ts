import { Router } from 'express'
import { z } from 'zod'
import { order_status, payment_status } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireRole } from '../middleware/auth'
import {
  formatOrderResponse,
  orderInclude,
  setOrderFinalPrice,
  updateOrderStatus,
  verifyPaymentProof,
} from '../services/orders.service'

const router = Router()
router.use(requireRole('admin', 'owner'))

// ---- Orders ----
router.get('/orders', async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? (req.query.status as order_status) : undefined
    const orders = await prisma.orders.findMany({
      where: status ? { status } : undefined,
      include: orderInclude,
      orderBy: { created_at: 'desc' },
    })
    res.json({ data: orders.map(formatOrderResponse) })
  } catch (err) {
    next(err)
  }
})

router.patch('/orders/:kode/status', async (req, res, next) => {
  try {
    const body = z
      .object({
        status: z.nativeEnum(order_status),
        catatan: z.string().optional(),
      })
      .parse(req.body)

    const updated = await updateOrderStatus(String(req.params.kode), body.status, req.user!, body.catatan)
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.patch('/orders/:kode/final-price', async (req, res, next) => {
  try {
    const body = z
      .object({
        harga_final: z.number().int().positive(),
        catatan_nego: z.string().optional(),
      })
      .parse(req.body)

    const updated = await setOrderFinalPrice(String(req.params.kode), body.harga_final, body.catatan_nego, req.user!)
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

// ---- Payments ----
router.patch('/payments/:id/verify', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'INVALID_ID', 'ID bukti pembayaran tidak valid.')

    const body = z
      .object({
        status: z.nativeEnum(payment_status),
        alasan: z.string().optional(),
        nominal_diterima: z.number().int().positive().optional(),
        paksa: z.boolean().optional(),
        catatan: z.string().optional(),
      })
      .parse(req.body)

    const order = await verifyPaymentProof(id, body.status, body.alasan, req.user!, {
      nominal_diterima: body.nominal_diterima,
      paksa: body.paksa,
      catatan: body.catatan,
    })
    res.json({ data: order })
  } catch (err) {
    next(err)
  }
})

// ---- Products CRUD ----
const productSchema = z.object({
  category_id: z.number().int().positive(),
  nama: z.string().trim().min(1).max(120),
  deskripsi: z.string().optional().nullable(),
  harga_dasar: z.number().int().min(0),
  minimal_order: z.number().int().min(1).default(12),
  estimasi_produksi_hari: z.number().int().min(1).default(14),
  gambar_url: z.string().max(255).optional().nullable(),
  model_url: z.string().max(255).optional().nullable(),
  aktif: z.boolean().default(true),
})

router.get('/products', async (_req, res, next) => {
  try {
    const rows = await prisma.products.findMany({
      include: { product_categories: true },
      orderBy: { id: 'asc' },
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/products', async (req, res, next) => {
  try {
    const body = productSchema.parse(req.body)
    const created = await prisma.products.create({ data: body })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = productSchema.partial().parse(req.body)
    const updated = await prisma.products.update({ where: { id }, data: body })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    await prisma.products.delete({ where: { id } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Fabrics CRUD ----
const fabricSchema = z.object({
  nama: z.string().trim().min(1).max(80),
  tambahan: z.number().int().default(0),
  deskripsi: z.string().optional().nullable(),
  aktif: z.boolean().default(true),
  category_ids: z.array(z.number().int().positive()).optional(),
})

router.get('/fabrics', async (_req, res, next) => {
  try {
    const rows = await prisma.fabrics.findMany({
      include: { fabric_categories: true },
      orderBy: { id: 'asc' },
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/fabrics', async (req, res, next) => {
  try {
    const { category_ids, ...data } = fabricSchema.parse(req.body)
    const created = await prisma.fabrics.create({
      data: {
        ...data,
        ...(category_ids?.length
          ? { fabric_categories: { create: category_ids.map((category_id) => ({ category_id })) } }
          : {}),
      },
      include: { fabric_categories: true },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/fabrics/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const { category_ids, ...data } = fabricSchema.partial().parse(req.body)
    const updated = await prisma.$transaction(async (tx) => {
      if (category_ids !== undefined) {
        await tx.fabric_categories.deleteMany({ where: { fabric_id: id } })
        if (category_ids.length) {
          await tx.fabric_categories.createMany({
            data: category_ids.map((category_id) => ({ fabric_id: id, category_id })),
          })
        }
      }
      return tx.fabrics.update({ where: { id }, data, include: { fabric_categories: true } })
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/fabrics/:id', async (req, res, next) => {
  try {
    await prisma.fabrics.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Print Techniques CRUD ----
const techniqueSchema = z.object({
  nama: z.string().trim().min(1).max(80),
  tambahan: z.number().int().default(0),
  deskripsi: z.string().optional().nullable(),
  aktif: z.boolean().default(true),
  category_ids: z.array(z.number().int().positive()).optional(),
})

router.get('/techniques', async (_req, res, next) => {
  try {
    const rows = await prisma.print_techniques.findMany({
      include: { technique_categories: true },
      orderBy: { id: 'asc' },
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/techniques', async (req, res, next) => {
  try {
    const { category_ids, ...data } = techniqueSchema.parse(req.body)
    const created = await prisma.print_techniques.create({
      data: {
        ...data,
        ...(category_ids?.length
          ? { technique_categories: { create: category_ids.map((category_id) => ({ category_id })) } }
          : {}),
      },
      include: { technique_categories: true },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/techniques/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const { category_ids, ...data } = techniqueSchema.partial().parse(req.body)
    const updated = await prisma.$transaction(async (tx) => {
      if (category_ids !== undefined) {
        await tx.technique_categories.deleteMany({ where: { technique_id: id } })
        if (category_ids.length) {
          await tx.technique_categories.createMany({
            data: category_ids.map((category_id) => ({ technique_id: id, category_id })),
          })
        }
      }
      return tx.print_techniques.update({ where: { id }, data, include: { technique_categories: true } })
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/techniques/:id', async (req, res, next) => {
  try {
    await prisma.print_techniques.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Print Sizes CRUD ----
const printSizeSchema = z.object({
  kode: z.string().trim().min(1).max(10),
  label: z.string().trim().min(1).max(20),
  dimensi: z.string().trim().min(1).max(30),
  tambahan: z.number().int().min(0),
})

router.get('/print-sizes', async (_req, res, next) => {
  try {
    res.json({ data: await prisma.print_sizes.findMany() })
  } catch (err) {
    next(err)
  }
})

router.post('/print-sizes', async (req, res, next) => {
  try {
    const body = printSizeSchema.parse(req.body)
    const row = await prisma.print_sizes.upsert({
      where: { kode: body.kode },
      update: { label: body.label, dimensi: body.dimensi, tambahan: body.tambahan },
      create: body,
    })
    res.status(201).json({ data: row })
  } catch (err) {
    next(err)
  }
})

router.delete('/print-sizes/:kode', async (req, res, next) => {
  try {
    await prisma.print_sizes.delete({ where: { kode: String(req.params.kode) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Discount Tiers CRUD ----
const tierSchema = z.object({
  min_qty: z.number().int().positive(),
  persen: z.number().min(0).max(100).nullable(),
  catatan: z.string().max(255).optional().nullable(),
})

router.get('/tiers', async (_req, res, next) => {
  try {
    const rows = await prisma.discount_tiers.findMany({ orderBy: { min_qty: 'asc' } })
    res.json({
      data: rows.map((t) => ({ ...t, persen: t.persen === null ? null : Number(t.persen) })),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/tiers', async (req, res, next) => {
  try {
    const body = tierSchema.parse(req.body)
    const created = await prisma.discount_tiers.create({ data: body })
    res.status(201).json({ data: { ...created, persen: created.persen === null ? null : Number(created.persen) } })
  } catch (err) {
    next(err)
  }
})

router.patch('/tiers/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = tierSchema.partial().parse(req.body)
    const updated = await prisma.discount_tiers.update({ where: { id }, data: body })
    res.json({ data: { ...updated, persen: updated.persen === null ? null : Number(updated.persen) } })
  } catch (err) {
    next(err)
  }
})

router.delete('/tiers/:id', async (req, res, next) => {
  try {
    await prisma.discount_tiers.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Store Settings ----
router.get('/settings', async (_req, res, next) => {
  try {
    const rows = await prisma.store_settings.findMany({ orderBy: { key: 'asc' } })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.put('/settings', async (req, res, next) => {
  try {
    const body = z.record(z.string(), z.union([z.string(), z.number()])).parse(req.body)
    await prisma.$transaction(
      Object.entries(body).map(([key, value]) =>
        prisma.store_settings.upsert({
          where: { key },
          update: { value: String(value), updated_at: new Date() },
          create: { key, value: String(value) },
        }),
      ),
    )
    res.json({ data: await prisma.store_settings.findMany({ orderBy: { key: 'asc' } }) })
  } catch (err) {
    next(err)
  }
})

// ---- Portfolio CRUD ----
const portfolioSchema = z.object({
  judul: z.string().trim().min(1).max(120),
  category_id: z.number().int().positive(),
  technique_id: z.number().int().positive().optional().nullable(),
  fabric_id: z.number().int().positive().optional().nullable(),
  jumlah: z.number().int().positive(),
  warna: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional().nullable(),
  gambar_url: z.string().max(255).optional().nullable(),
})

router.get('/portfolio', async (_req, res, next) => {
  try {
    const rows = await prisma.portfolio_items.findMany({
      include: { product_categories: true, fabrics: true, print_techniques: true },
      orderBy: { id: 'asc' },
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.post('/portfolio', async (req, res, next) => {
  try {
    const body = portfolioSchema.parse(req.body)
    const created = await prisma.portfolio_items.create({ data: body })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/portfolio/:id', async (req, res, next) => {
  try {
    const body = portfolioSchema.partial().parse(req.body)
    const updated = await prisma.portfolio_items.update({ where: { id: Number(req.params.id) }, data: body })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/portfolio/:id', async (req, res, next) => {
  try {
    await prisma.portfolio_items.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Stock Materials & Movements ----
router.get('/stock', async (_req, res, next) => {
  try {
    const [materialsRaw, movementsRaw] = await Promise.all([
      prisma.materials.findMany({
        where: { aktif: true },
        include: {
          products: { select: { id: true, nama: true } },
          fabrics: { select: { id: true, nama: true } },
        },
        orderBy: { id: 'asc' },
      }),
      prisma.stock_movements.findMany({
        include: {
          materials: { select: { id: true, kode: true, nama: true, satuan: true } },
          users: { select: { id: true, nama: true } },
          orders: { select: { id: true, kode: true } },
        },
        orderBy: { waktu: 'desc' },
        take: 100,
      }),
    ])

    const materials = materialsRaw.map((m) => ({
      ...m,
      on_hand: Number(m.on_hand),
      reserved: Number(m.reserved),
      available: Number(m.on_hand) - Number(m.reserved),
      stok_minimum: Number(m.stok_minimum),
    }))

    const movements = movementsRaw.map((mv) => ({
      ...mv,
      id: Number(mv.id),
      qty: Number(mv.qty),
      delta_on_hand: Number(mv.delta_on_hand),
      delta_reserved: Number(mv.delta_reserved),
      saldo_on_hand: Number(mv.saldo_on_hand),
      saldo_reserved: Number(mv.saldo_reserved),
    }))

    res.json({
      data: {
        materials,
        low_stock: materials.filter((m) => m.kelompok !== 'paket' && m.available < m.stok_minimum),
        movements,
      },
    })
  } catch (err) {
    next(err)
  }
})

router.post('/stock', async (req, res, next) => {
  try {
    const body = z
      .object({
        material_id: z.number().int().positive(),
        delta: z.number().refine((v) => v !== 0, 'Delta tidak boleh 0'),
        catatan: z.string().trim().min(1, 'Alasan penyesuaian wajib diisi').max(255),
      })
      .parse(req.body)

    const material = await prisma.materials.findUnique({ where: { id: body.material_id } })
    if (!material) throw new AppError(404, 'MATERIAL_NOT_FOUND', 'Bahan tidak ditemukan.')

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(req.user!.id)}, true)`
      await tx.$executeRaw`SELECT fn_adjust_stock(${body.material_id}::int, ${body.delta}::numeric, ${body.catatan}::text)`
    })

    const [updated, latestMovement] = await Promise.all([
      prisma.materials.findUniqueOrThrow({ where: { id: body.material_id } }),
      prisma.stock_movements.findFirst({
        where: { material_id: body.material_id },
        orderBy: { id: 'desc' },
      }),
    ])

    res.status(201).json({
      data: {
        material: {
          ...updated,
          on_hand: Number(updated.on_hand),
          reserved: Number(updated.reserved),
          available: Number(updated.on_hand) - Number(updated.reserved),
          stok_minimum: Number(updated.stok_minimum),
        },
        movement: latestMovement
          ? {
              ...latestMovement,
              id: Number(latestMovement.id),
              qty: Number(latestMovement.qty),
              delta_on_hand: Number(latestMovement.delta_on_hand),
              delta_reserved: Number(latestMovement.delta_reserved),
              saldo_on_hand: Number(latestMovement.saldo_on_hand),
              saldo_reserved: Number(latestMovement.saldo_reserved),
            }
          : null,
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
