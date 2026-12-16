import { Router } from 'express'
import { z } from 'zod'
import { material_group, material_unit } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { toPrismaSize, fromPrismaSize } from '../lib/sizeKey'
import type { ApiSizeKey } from '../lib/pricing'
import { requireRole } from '../middleware/auth'

const router = Router()
router.use(requireRole('admin', 'owner'))

const sizeKeyInput = z.enum(['S', 'M', 'L', 'XL', '2XL', '3XL', 'ALL'])

const materialSchema = z.object({
  kode: z.string().trim().min(1).max(30),
  nama: z.string().trim().min(1).max(120),
  kelompok: z.nativeEnum(material_group),
  satuan: z.nativeEnum(material_unit),
  product_id: z.number().int().positive().optional().nullable(),
  fabric_id: z.number().int().positive().optional().nullable(),
  warna: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Warna harus format #RRGGBB')
    .transform((v) => v.toUpperCase())
    .optional()
    .nullable(),
  size: sizeKeyInput.optional().nullable(),
  stok_minimum: z.number().min(0).default(0),
  harga_beli_terakhir: z.number().int().min(0).default(0),
  aktif: z.boolean().default(true),
})

function serializeMaterial<
  T extends {
    on_hand: unknown
    reserved: unknown
    stok_minimum: unknown
    size: Parameters<typeof fromPrismaSize>[0] | null
    kelompok: material_group
  },
>(m: T) {
  const on_hand = Number(m.on_hand)
  const reserved = Number(m.reserved)
  const available = on_hand - reserved
  const stok_minimum = Number(m.stok_minimum)
  const status =
    m.kelompok === 'paket' ? 'paket' : available <= 0 ? 'habis' : available < stok_minimum ? 'menipis' : 'aman'
  return {
    ...m,
    size: m.size ? fromPrismaSize(m.size) : null,
    on_hand,
    reserved,
    available,
    stok_minimum,
    status,
  }
}

// ---- Materials CRUD + Views ----
router.get('/materials', async (req, res, next) => {
  try {
    const kelompok = typeof req.query.kelompok === 'string' ? (req.query.kelompok as material_group) : undefined
    const includeInactive = req.query.include_inactive === 'true'

    const rows = await prisma.materials.findMany({
      where: {
        ...(includeInactive ? {} : { aktif: true }),
        ...(kelompok ? { kelompok } : {}),
      },
      include: {
        products: { select: { id: true, nama: true } },
        fabrics: { select: { id: true, nama: true } },
      },
      orderBy: [{ kelompok: 'asc' }, { id: 'asc' }],
    })
    res.json({ data: rows.map(serializeMaterial) })
  } catch (err) {
    next(err)
  }
})

router.post('/materials', async (req, res, next) => {
  try {
    const body = materialSchema.parse(req.body)
    const created = await prisma.materials.create({
      data: {
        kode: body.kode,
        nama: body.nama,
        kelompok: body.kelompok,
        satuan: body.satuan,
        product_id: body.product_id ?? null,
        fabric_id: body.fabric_id ?? null,
        warna: body.warna ?? null,
        size: body.size ? toPrismaSize(body.size as ApiSizeKey) : null,
        stok_minimum: body.stok_minimum,
        harga_beli_terakhir: body.harga_beli_terakhir,
        aktif: body.aktif,
      },
    })
    res.status(201).json({ data: serializeMaterial(created) })
  } catch (err) {
    next(err)
  }
})

router.patch('/materials/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = materialSchema.partial().parse(req.body)
    const updated = await prisma.materials.update({
      where: { id },
      data: {
        ...(body.kode !== undefined ? { kode: body.kode } : {}),
        ...(body.nama !== undefined ? { nama: body.nama } : {}),
        ...(body.kelompok !== undefined ? { kelompok: body.kelompok } : {}),
        ...(body.satuan !== undefined ? { satuan: body.satuan } : {}),
        ...(body.product_id !== undefined ? { product_id: body.product_id } : {}),
        ...(body.fabric_id !== undefined ? { fabric_id: body.fabric_id } : {}),
        ...(body.warna !== undefined ? { warna: body.warna } : {}),
        ...(body.size !== undefined ? { size: body.size ? toPrismaSize(body.size as ApiSizeKey) : null } : {}),
        ...(body.stok_minimum !== undefined ? { stok_minimum: body.stok_minimum } : {}),
        ...(body.harga_beli_terakhir !== undefined ? { harga_beli_terakhir: body.harga_beli_terakhir } : {}),
        ...(body.aktif !== undefined ? { aktif: body.aktif } : {}),
      },
    })
    res.json({ data: serializeMaterial(updated) })
  } catch (err) {
    next(err)
  }
})

router.delete('/materials/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const usedMovements = await prisma.stock_movements.count({ where: { material_id: id } })
    if (usedMovements > 0) {
      throw new AppError(
        409,
        'MATERIAL_IN_USE',
        'Bahan sudah memiliki riwayat mutasi stok. Nonaktifkan saja (aktif = false).',
      )
    }
    await prisma.materials.delete({ where: { id } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

router.get('/materials/shortage', async (_req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<
      Array<{
        material_id: number
        kode: string
        nama: string
        satuan: string
        kebutuhan: unknown
        available: unknown
        kurang: unknown
      }>
    >`SELECT material_id, kode, nama, satuan, kebutuhan, available, kurang FROM v_material_shortage ORDER BY kurang DESC`
    res.json({
      data: rows.map((r) => ({
        ...r,
        kebutuhan: Number(r.kebutuhan),
        available: Number(r.available),
        kurang: Number(r.kurang),
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.get('/materials/valuation', async (_req, res, next) => {
  try {
    const rows = await prisma.$queryRaw<
      Array<{ kelompok: string; jumlah_bahan: bigint; nilai: bigint }>
    >`SELECT kelompok, jumlah_bahan, nilai FROM v_inventory_value ORDER BY kelompok ASC`
    const items = rows.map((r) => ({
      kelompok: r.kelompok,
      jumlah_bahan: Number(r.jumlah_bahan),
      nilai: Number(r.nilai),
    }))
    res.json({
      data: {
        total_nilai: items.reduce((s, x) => s + x.nilai, 0),
        by_group: items,
      },
    })
  } catch (err) {
    next(err)
  }
})

// ---- BOM: Material Components (Paket) ----
router.get('/bom/components', async (_req, res, next) => {
  try {
    const rows = await prisma.material_components.findMany({
      include: {
        materials_material_components_parent_idTomaterials: { select: { id: true, kode: true, nama: true } },
        materials_material_components_child_idTomaterials: { select: { id: true, kode: true, nama: true, satuan: true } },
      },
      orderBy: [{ parent_id: 'asc' }, { child_id: 'asc' }],
    })
    res.json({
      data: rows.map((r) => ({
        parent_id: r.parent_id,
        child_id: r.child_id,
        qty: Number(r.qty),
        parent: r.materials_material_components_parent_idTomaterials,
        child: r.materials_material_components_child_idTomaterials,
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.put('/bom/components', async (req, res, next) => {
  try {
    const body = z
      .object({
        parent_id: z.number().int().positive(),
        child_id: z.number().int().positive(),
        qty: z.number().positive(),
      })
      .parse(req.body)

    const saved = await prisma.material_components.upsert({
      where: { parent_id_child_id: { parent_id: body.parent_id, child_id: body.child_id } },
      update: { qty: body.qty },
      create: body,
    })
    res.json({ data: { ...saved, qty: Number(saved.qty) } })
  } catch (err) {
    next(err)
  }
})

router.delete('/bom/components/:parentId/:childId', async (req, res, next) => {
  try {
    await prisma.material_components.delete({
      where: {
        parent_id_child_id: {
          parent_id: Number(req.params.parentId),
          child_id: Number(req.params.childId),
        },
      },
    })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- BOM: Product BOM ----
router.get('/bom/products', async (req, res, next) => {
  try {
    const product_id = req.query.product_id ? Number(req.query.product_id) : undefined
    const rows = await prisma.product_bom.findMany({
      where: product_id ? { product_id } : undefined,
      include: {
        products: { select: { id: true, nama: true } },
        materials: { select: { id: true, kode: true, nama: true, satuan: true, kelompok: true } },
      },
      orderBy: [{ product_id: 'asc' }, { material_id: 'asc' }],
    })
    res.json({
      data: rows.map((r) => ({ ...r, qty_per_pcs: Number(r.qty_per_pcs) })),
    })
  } catch (err) {
    next(err)
  }
})

router.put('/bom/products', async (req, res, next) => {
  try {
    const body = z
      .object({
        product_id: z.number().int().positive(),
        material_id: z.number().int().positive(),
        qty_per_pcs: z.number().positive(),
      })
      .parse(req.body)

    const saved = await prisma.product_bom.upsert({
      where: { product_id_material_id: { product_id: body.product_id, material_id: body.material_id } },
      update: { qty_per_pcs: body.qty_per_pcs },
      create: body,
    })
    res.json({ data: { ...saved, qty_per_pcs: Number(saved.qty_per_pcs) } })
  } catch (err) {
    next(err)
  }
})

router.delete('/bom/products/:productId/:materialId', async (req, res, next) => {
  try {
    await prisma.product_bom.delete({
      where: {
        product_id_material_id: {
          product_id: Number(req.params.productId),
          material_id: Number(req.params.materialId),
        },
      },
    })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- BOM: Technique BOM ----
router.get('/bom/techniques', async (req, res, next) => {
  try {
    const technique_id = req.query.technique_id ? Number(req.query.technique_id) : undefined
    const rows = await prisma.technique_bom.findMany({
      where: technique_id ? { technique_id } : undefined,
      include: {
        print_techniques: { select: { id: true, nama: true } },
        print_sizes: true,
        materials: { select: { id: true, kode: true, nama: true, satuan: true, kelompok: true } },
      },
      orderBy: [{ technique_id: 'asc' }, { print_size_kode: 'asc' }, { material_id: 'asc' }],
    })
    res.json({
      data: rows.map((r) => ({ ...r, qty_per_pcs: Number(r.qty_per_pcs) })),
    })
  } catch (err) {
    next(err)
  }
})

router.put('/bom/techniques', async (req, res, next) => {
  try {
    const body = z
      .object({
        technique_id: z.number().int().positive(),
        print_size_kode: z.string().trim().min(1).max(10),
        material_id: z.number().int().positive(),
        qty_per_pcs: z.number().positive(),
      })
      .parse(req.body)

    const saved = await prisma.technique_bom.upsert({
      where: {
        technique_id_print_size_kode_material_id: {
          technique_id: body.technique_id,
          print_size_kode: body.print_size_kode,
          material_id: body.material_id,
        },
      },
      update: { qty_per_pcs: body.qty_per_pcs },
      create: body,
    })
    res.json({ data: { ...saved, qty_per_pcs: Number(saved.qty_per_pcs) } })
  } catch (err) {
    next(err)
  }
})

router.delete('/bom/techniques/:techniqueId/:printSizeKode/:materialId', async (req, res, next) => {
  try {
    await prisma.technique_bom.delete({
      where: {
        technique_id_print_size_kode_material_id: {
          technique_id: Number(req.params.techniqueId),
          print_size_kode: String(req.params.printSizeKode),
          material_id: Number(req.params.materialId),
        },
      },
    })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Cek Ketersediaan Stok Pesanan & Reservasi ----
router.get('/orders/:kode/stock-check', async (req, res, next) => {
  try {
    const order = await prisma.orders.findUnique({ where: { kode: String(req.params.kode) } })
    if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Pesanan tidak ditemukan.')

    const [availability, missingBase, reservations] = await Promise.all([
      prisma.$queryRaw<
        Array<{ material_id: number; kode: string; nama: string; satuan: string; butuh: unknown; tersedia: unknown; kurang: unknown }>
      >`
        SELECT c.material_id, m.kode, m.nama, m.satuan, c.butuh, c.tersedia, c.kurang
        FROM fn_check_availability(${order.id}::int) c
        JOIN materials m ON m.id = c.material_id
        ORDER BY c.kurang DESC, m.id ASC
      `,
      prisma.$queryRaw<Array<{ order_item_id: number; size: string; qty: number }>>`
        SELECT order_item_id, size::text AS size, qty FROM fn_missing_base(${order.id}::int)
      `,
      prisma.stock_reservations.findMany({
        where: { order_id: order.id },
        include: { materials: { select: { id: true, kode: true, nama: true, satuan: true } } },
        orderBy: { material_id: 'asc' },
      }),
    ])

    const items = availability.map((a) => ({
      ...a,
      butuh: Number(a.butuh),
      tersedia: Number(a.tersedia),
      kurang: Number(a.kurang),
    }))

    res.json({
      data: {
        order_id: order.id,
        kode: order.kode,
        bahan_khusus: order.bahan_khusus,
        ready: order.bahan_khusus || (missingBase.length === 0 && items.every((i) => i.kurang <= 0)),
        missing_base: missingBase,
        availability: items,
        reservations: reservations.map((r) => ({ ...r, qty: Number(r.qty) })),
      },
    })
  } catch (err) {
    next(err)
  }
})

// ---- Pembelian Bahan (Material Purchases -> Otomatis tambah stok + buat expense) ----
router.get('/purchases', async (_req, res, next) => {
  try {
    const rows = await prisma.material_purchases.findMany({
      include: {
        users: { select: { id: true, nama: true } },
        expenses: true,
        material_purchase_items: {
          include: { materials: { select: { id: true, kode: true, nama: true, satuan: true } } },
        },
      },
      orderBy: [{ tanggal: 'desc' }, { id: 'desc' }],
      take: 100,
    })
    res.json({
      data: rows.map((p) => ({
        ...p,
        material_purchase_items: p.material_purchase_items.map((i) => ({ ...i, qty: Number(i.qty) })),
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.post('/purchases', async (req, res, next) => {
  try {
    const body = z
      .object({
        tanggal: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Tanggal harus format YYYY-MM-DD')
          .optional(),
        pemasok: z.string().trim().min(1).max(120),
        catatan: z.string().optional().nullable(),
        items: z
          .array(
            z.object({
              material_id: z.number().int().positive(),
              qty: z.number().positive(),
              harga_satuan: z.number().int().min(0),
            }),
          )
          .min(1, 'Minimal 1 item pembelian'),
      })
      .parse(req.body)

    const purchaseId = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.user_id', ${String(req.user!.id)}, true)`

      const purchase = await tx.material_purchases.create({
        data: {
          ...(body.tanggal ? { tanggal: new Date(body.tanggal) } : {}),
          pemasok: body.pemasok,
          catatan: body.catatan ?? null,
          dibuat_oleh: req.user!.id,
        },
      })

      // Trigger purchase_items_after_insert otomatis:
      // 1. fn_stock_move('pembelian') -> tambah on_hand & catat stock_movements
      // 2. update materials.harga_beli_terakhir
      // 3. update material_purchases.total
      // 4. upsert expenses(purchase_id)
      for (const item of body.items) {
        await tx.material_purchase_items.create({
          data: {
            purchase_id: purchase.id,
            material_id: item.material_id,
            qty: item.qty,
            harga_satuan: item.harga_satuan,
          },
        })
      }

      return purchase.id
    })

    const full = await prisma.material_purchases.findUniqueOrThrow({
      where: { id: purchaseId },
      include: {
        users: { select: { id: true, nama: true } },
        expenses: true,
        material_purchase_items: {
          include: { materials: { select: { id: true, kode: true, nama: true, satuan: true } } },
        },
      },
    })

    res.status(201).json({
      data: {
        ...full,
        material_purchase_items: full.material_purchase_items.map((i) => ({ ...i, qty: Number(i.qty) })),
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
