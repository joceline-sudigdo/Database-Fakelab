// Modul stok bahan + resep/BOM (role C). Kontrak: docs/prd-backend.md §9.4 (panel bahan) dan §9.6.
// Stok TIDAK pernah di-UPDATE langsung: hanya lewat pembelian (trigger), fn_adjust_stock, atau trigger status pesanan.
import { Router } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import { h, intParam, q, read, withActor, type Row, type Tx } from '../lib/db'
import { requireRole } from '../middleware/auth'

const GROUPS = ['bahan_dasar', 'tinta', 'film', 'kemasan', 'aksesori', 'paket'] as const
const UNITS = ['pcs', 'gram', 'meter', 'lembar', 'ml'] as const
const SIZES = ['S', 'M', 'L', 'XL', '2XL', '3XL', 'ALL'] as const
const MOVES = ['reservasi', 'lepas_reservasi', 'pemakaian', 'pembelian', 'penyesuaian'] as const

const MATERIAL_COLS = Prisma.sql`
  m.id, m.kode, m.nama, m.kelompok::text AS kelompok, m.satuan::text AS satuan, m.product_id, m.fabric_id,
  m.warna, m.size::text AS size, m.on_hand::float8 AS on_hand, m.reserved::float8 AS reserved,
  (m.on_hand - m.reserved)::float8 AS available, m.stok_minimum::float8 AS stok_minimum,
  m.harga_beli_terakhir, m.aktif,
  CASE WHEN m.kelompok = 'paket' THEN NULL
       WHEN m.on_hand - m.reserved <= 0 THEN 'habis'
       WHEN m.on_hand - m.reserved < m.stok_minimum THEN 'menipis' ELSE 'aman' END AS status`

const where = (parts: Prisma.Sql[]) => (parts.length ? Prisma.sql`WHERE ${Prisma.join(parts, ' AND ')}` : Prisma.empty)

// ---------------------------------------------------------------------------
// Admin (mount di /api/admin)
// ---------------------------------------------------------------------------
export const adminStockRouter = Router()
for (const p of ['/materials', '/bom', '/stock', '/purchases', '/stock-adjustments', '/orders/:kode/materials',
                 '/orders/:kode/special-material']) {
  adminStockRouter.use(p, requireRole('admin', 'owner'))
}

// ---- Bahan ----
adminStockRouter.get('/materials', h(async (req, res) => {
  const parts: Prisma.Sql[] = []
  if (req.query.kelompok !== undefined) parts.push(Prisma.sql`m.kelompok = ${z.enum(GROUPS).parse(req.query.kelompok)}::material_group`)
  if (req.query.aktif !== 'semua') parts.push(Prisma.sql`m.aktif`)
  if (typeof req.query.q === 'string' && req.query.q.trim()) {
    const like = `%${req.query.q.trim()}%`
    parts.push(Prisma.sql`(m.kode ILIKE ${like} OR m.nama ILIKE ${like})`)
  }
  if (req.query.productId !== undefined) parts.push(Prisma.sql`m.product_id = ${intParam(String(req.query.productId), 'productId')}`)
  let rows = await read<Row[]>(Prisma.sql`
    SELECT ${MATERIAL_COLS}, p.nama AS produk, f.nama AS kain
      FROM materials m LEFT JOIN products p ON p.id = m.product_id LEFT JOIN fabrics f ON f.id = m.fabric_id
     ${where(parts)} ORDER BY m.kelompok, m.kode`)
  if (req.query.status !== undefined) {
    const st = z.enum(['aman', 'menipis', 'habis']).parse(req.query.status)
    rows = rows.filter((r) => r.status === st)
  }
  res.json({ data: rows })
}))

const materialBody = z.object({
  kode: z.string().trim().min(1).max(30),
  nama: z.string().trim().min(1).max(120),
  kelompok: z.enum(GROUPS),
  satuan: z.enum(UNITS),
  productId: z.number().int().positive().nullish(),
  fabricId: z.number().int().positive().nullish(),
  warna: z.string().regex(/^#[0-9a-fA-F]{6}$/).transform((s) => s.toUpperCase()).nullish(),
  size: z.enum(SIZES).nullish(),
  stokMinimum: z.number().min(0).optional(),
  aktif: z.boolean().optional(),
}).strict() // on_hand / reserved ditolak: stok hanya berubah lewat pembelian atau penyesuaian

adminStockRouter.post('/materials', h(async (req, res) => {
  const b = materialBody.parse(req.body)
  const row = await withActor(req.user!.id, null, (tx) => q(tx, Prisma.sql`
    INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size, stok_minimum, aktif)
    VALUES (${b.kode}, ${b.nama}, ${b.kelompok}::material_group, ${b.satuan}::material_unit, ${b.productId ?? null},
            ${b.fabricId ?? null}, ${b.warna ?? null}, ${b.size ?? null}::size_key, ${b.stokMinimum ?? 0}, ${b.aktif ?? true})
    RETURNING id`))
  res.status(201).json({ data: row[0] })
}))

adminStockRouter.patch('/materials/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  const b = materialBody.partial().parse(req.body)
  await withActor(req.user!.id, null, async (tx) => {
    const cur = await q<Row[]>(tx, Prisma.sql`
      SELECT kode, nama, kelompok::text AS kelompok, satuan::text AS satuan, product_id, fabric_id, warna,
             size::text AS size, stok_minimum::float8 AS stok_minimum, aktif
        FROM materials WHERE id = ${id} FOR UPDATE`)
    if (!cur[0]) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Bahan tidak ditemukan.')
    const m = { ...cur[0], ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) } as Row
    await tx.$executeRaw`
      UPDATE materials SET kode = ${m.kode as string}, nama = ${m.nama as string},
             kelompok = ${m.kelompok as string}::material_group, satuan = ${m.satuan as string}::material_unit,
             product_id = ${(m.productId as number) ?? null}, fabric_id = ${(m.fabricId as number) ?? null},
             warna = ${(m.warna as string) ?? null}, size = ${(m.size as string) ?? null}::size_key,
             stok_minimum = ${m.stokMinimum as number}, aktif = ${m.aktif as boolean}
       WHERE id = ${id}`
  })
  res.json({ data: { id } })
}))

adminStockRouter.delete('/materials/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  await withActor(req.user!.id, null, async (tx) => {
    const [u] = await q<{ n: number }[]>(tx, Prisma.sql`
      SELECT ((SELECT count(*) FROM stock_movements WHERE material_id = ${id})
            + (SELECT count(*) FROM product_bom WHERE material_id = ${id})
            + (SELECT count(*) FROM technique_bom WHERE material_id = ${id})
            + (SELECT count(*) FROM material_components WHERE parent_id = ${id} OR child_id = ${id}))::int AS n`)
    if (u.n > 0) throw new AppError(409, 'MASIH_DIPAKAI', 'Bahan punya riwayat stok atau dipakai resep. Nonaktifkan saja.')
    const del = await tx.$executeRaw`DELETE FROM materials WHERE id = ${id}`
    if (del === 0) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Bahan tidak ditemukan.')
  })
  res.status(204).end()
}))

// ---- Komponen paket ----
adminStockRouter.get('/materials/:id/components', h(async (req, res) => {
  const id = intParam(req.params.id)
  res.json({ data: await read(Prisma.sql`
    SELECT mc.child_id AS material_id, m.kode, m.nama, m.satuan::text AS satuan, mc.qty::float8 AS qty
      FROM material_components mc JOIN materials m ON m.id = mc.child_id
     WHERE mc.parent_id = ${id} ORDER BY m.kode`) })
}))

const componentList = z.array(z.object({ materialId: z.number().int().positive(), qty: z.number().positive() }))

adminStockRouter.put('/materials/:id/components', h(async (req, res) => {
  const id = intParam(req.params.id)
  const items = componentList.parse(req.body)
  await withActor(req.user!.id, null, async (tx) => {
    await tx.$executeRaw`DELETE FROM material_components WHERE parent_id = ${id}`
    for (const it of items) {
      // trigger menolak BUKAN_PAKET dan SIKLUS_BOM
      await tx.$executeRaw`INSERT INTO material_components(parent_id, child_id, qty) VALUES (${id}, ${it.materialId}, ${it.qty})`
    }
  })
  res.json({ data: { parentId: id, jumlah: items.length } })
}))

// ---- Resep produk dan teknik ----
/** Cek rujukan resep sebelum menyimpan, supaya pesan error-nya jelas (bukan "masih dipakai"). */
async function checkRecipeRefs(tx: Tx, owner: { table: 'products' | 'print_techniques'; id: number; label: string },
  materialIds: number[], sizeKodes: string[] = []) {
  const own = await tx.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM ${Prisma.raw(owner.table)} WHERE id = ${owner.id}`
  if (!own[0]?.n) throw new AppError(404, 'TIDAK_DITEMUKAN', `${owner.label} tidak ditemukan.`)
  const mats = [...new Set(materialIds)]
  if (mats.length) {
    const found = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM materials WHERE id IN (${Prisma.join(mats)})`
    const missing = mats.filter((m) => !found.some((f) => f.id === m))
    if (missing.length) throw new AppError(422, 'BAHAN_TIDAK_ADA', `Bahan tidak ditemukan (id ${missing.join(', ')}).`)
  }
  const sizes = [...new Set(sizeKodes)]
  if (sizes.length) {
    const found = await tx.$queryRaw<{ kode: string }[]>`SELECT kode FROM print_sizes WHERE kode IN (${Prisma.join(sizes)})`
    const missing = sizes.filter((k) => !found.some((f) => f.kode === k))
    if (missing.length) throw new AppError(422, 'UKURAN_TIDAK_ADA', `Ukuran cetak tidak dikenal: ${missing.join(', ')}.`)
  }
}

// Pilihan untuk layar resep: produk, teknik, ukuran cetak beserta jumlah baris resep masing-masing.
adminStockRouter.get('/bom/options', h(async (_req, res) => {
  const [products, techniques, printSizes] = await Promise.all([
    read(Prisma.sql`SELECT p.id, p.nama, p.aktif, (SELECT count(*)::int FROM product_bom b WHERE b.product_id = p.id) AS jumlah_resep
                      FROM products p ORDER BY p.nama`),
    read(Prisma.sql`SELECT t.id, t.nama, t.aktif, (SELECT count(*)::int FROM technique_bom b WHERE b.technique_id = t.id) AS jumlah_resep
                      FROM print_techniques t ORDER BY t.nama`),
    read(Prisma.sql`SELECT kode, label, dimensi FROM print_sizes ORDER BY tambahan, kode`),
  ])
  res.json({ data: { products, techniques, printSizes } })
}))

adminStockRouter.get('/bom/products/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  res.json({ data: await read(Prisma.sql`
    SELECT pb.material_id, m.kode, m.nama, m.satuan::text AS satuan, pb.qty_per_pcs::float8 AS qty_per_pcs
      FROM product_bom pb JOIN materials m ON m.id = pb.material_id WHERE pb.product_id = ${id} ORDER BY m.kode`) })
}))

adminStockRouter.put('/bom/products/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  const items = z.array(z.object({ materialId: z.number().int().positive(), qtyPerPcs: z.number().positive() })).parse(req.body)
  await withActor(req.user!.id, null, async (tx) => {
    await checkRecipeRefs(tx, { table: 'products', id, label: 'Produk' }, items.map((i) => i.materialId))
    await tx.$executeRaw`DELETE FROM product_bom WHERE product_id = ${id}`
    for (const it of items) {
      await tx.$executeRaw`INSERT INTO product_bom(product_id, material_id, qty_per_pcs) VALUES (${id}, ${it.materialId}, ${it.qtyPerPcs})`
    }
  })
  res.json({ data: { productId: id, jumlah: items.length } })
}))

adminStockRouter.get('/bom/techniques/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  res.json({ data: await read(Prisma.sql`
    SELECT tb.print_size_kode, tb.material_id, m.kode, m.nama, m.satuan::text AS satuan, tb.qty_per_pcs::float8 AS qty_per_pcs
      FROM technique_bom tb JOIN materials m ON m.id = tb.material_id
     WHERE tb.technique_id = ${id} ORDER BY tb.print_size_kode, m.kode`) })
}))

adminStockRouter.put('/bom/techniques/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  const items = z.array(z.object({
    printSizeKode: z.string().min(1).max(10), materialId: z.number().int().positive(), qtyPerPcs: z.number().positive(),
  })).parse(req.body)
  await withActor(req.user!.id, null, async (tx) => {
    await checkRecipeRefs(tx, { table: 'print_techniques', id, label: 'Teknik sablon' },
      items.map((i) => i.materialId), items.map((i) => i.printSizeKode))
    await tx.$executeRaw`DELETE FROM technique_bom WHERE technique_id = ${id}`
    for (const it of items) {
      await tx.$executeRaw`INSERT INTO technique_bom(technique_id, print_size_kode, material_id, qty_per_pcs)
                           VALUES (${id}, ${it.printSizeKode}, ${it.materialId}, ${it.qtyPerPcs})`
    }
  })
  res.json({ data: { techniqueId: id, jumlah: items.length } })
}))

// ---- Mutasi, stok menipis, kekurangan ----
adminStockRouter.get('/stock/movements', h(async (req, res) => {
  const parts: Prisma.Sql[] = []
  const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  if (req.query.materialId !== undefined) parts.push(Prisma.sql`sm.material_id = ${intParam(String(req.query.materialId), 'materialId')}`)
  if (req.query.jenis !== undefined) parts.push(Prisma.sql`sm.jenis = ${z.enum(MOVES).parse(req.query.jenis)}::movement_type`)
  if (req.query.orderKode !== undefined) parts.push(Prisma.sql`o.kode = ${String(req.query.orderKode)}`)
  if (req.query.from !== undefined) parts.push(Prisma.sql`sm.waktu >= ${d.parse(req.query.from)}::date`)
  if (req.query.to !== undefined) parts.push(Prisma.sql`sm.waktu < (${d.parse(req.query.to)}::date + 1)`)
  const page = Math.max(1, Number(req.query.page) || 1)
  const size = Math.min(200, Math.max(1, Number(req.query.pageSize) || 50))
  const rows = await read(Prisma.sql`
    SELECT sm.id, sm.waktu, sm.jenis::text AS jenis, sm.material_id, m.kode, m.nama, m.satuan::text AS satuan,
           sm.qty::float8 AS qty, sm.delta_on_hand::float8 AS delta_on_hand, sm.delta_reserved::float8 AS delta_reserved,
           sm.saldo_on_hand::float8 AS saldo_on_hand, sm.saldo_reserved::float8 AS saldo_reserved,
           sm.harga_satuan, o.kode AS order_kode, sm.purchase_id, sm.catatan, u.nama AS oleh_nama
      FROM stock_movements sm
      JOIN materials m ON m.id = sm.material_id
      LEFT JOIN orders o ON o.id = sm.order_id
      LEFT JOIN users u ON u.id = sm.oleh
     ${where(parts)}
     ORDER BY sm.id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`)
  const [t] = await read<{ n: number }[]>(Prisma.sql`
    SELECT count(*)::int AS n FROM stock_movements sm LEFT JOIN orders o ON o.id = sm.order_id ${where(parts)}`)
  res.json({ data: rows, meta: { page, pageSize: size, total: t.n } })
}))

adminStockRouter.get('/stock/low', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`
    SELECT id, kode, nama, kelompok::text AS kelompok, satuan::text AS satuan, on_hand::float8 AS on_hand,
           reserved::float8 AS reserved, available::float8 AS available, stok_minimum::float8 AS stok_minimum, status
      FROM v_material_stock WHERE status <> 'aman' ORDER BY status, available`) })
}))

adminStockRouter.get('/stock/shortage', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`
    SELECT material_id, kode, nama, satuan::text AS satuan, kebutuhan::float8 AS kebutuhan,
           available::float8 AS available, kurang::float8 AS kurang
      FROM v_material_shortage ORDER BY kurang DESC`) })
}))

// ---- Pembelian bahan (trigger: tambah stok, harga beli terakhir, expenses) ----
adminStockRouter.get('/purchases', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`
    SELECT mp.id, mp.tanggal, mp.pemasok, mp.catatan, mp.total, u.nama AS dibuat_oleh_nama, mp.created_at,
           COALESCE(json_agg(json_build_object('materialId', pi.material_id, 'kode', m.kode, 'nama', m.nama,
                    'qty', pi.qty::float8, 'hargaSatuan', pi.harga_satuan, 'subtotal', pi.subtotal)
                    ORDER BY pi.id) FILTER (WHERE pi.id IS NOT NULL), '[]') AS items
      FROM material_purchases mp
      LEFT JOIN material_purchase_items pi ON pi.purchase_id = mp.id
      LEFT JOIN materials m ON m.id = pi.material_id
      LEFT JOIN users u ON u.id = mp.dibuat_oleh
     GROUP BY mp.id, u.nama ORDER BY mp.tanggal DESC, mp.id DESC`) })
}))

adminStockRouter.post('/purchases', h(async (req, res) => {
  const b = z.object({
    pemasok: z.string().trim().min(1).max(120),
    tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    catatan: z.string().max(500).optional(),
    items: z.array(z.object({
      materialId: z.number().int().positive(), qty: z.number().positive(), hargaSatuan: z.number().int().min(0),
    })).min(1),
  }).parse(req.body)
  const data = await withActor(req.user!.id, null, async (tx) => {
    const [p] = await q<{ id: number }[]>(tx, Prisma.sql`
      INSERT INTO material_purchases(tanggal, pemasok, catatan, dibuat_oleh)
      VALUES (COALESCE(${b.tanggal ?? null}::date, current_date), ${b.pemasok}, ${b.catatan ?? null}, ${req.user!.id})
      RETURNING id`)
    for (const it of b.items) {
      await tx.$executeRaw`INSERT INTO material_purchase_items(purchase_id, material_id, qty, harga_satuan)
                           VALUES (${p.id}, ${it.materialId}, ${it.qty}, ${it.hargaSatuan})`
    }
    const [out] = await q(tx, Prisma.sql`SELECT id, tanggal, pemasok, total FROM material_purchases WHERE id = ${p.id}`)
    return out
  })
  res.status(201).json({ data })
}))

// ---- Penyesuaian stok (stock opname). Admin dibatasi ±10% dari stok fisik; owner bebas. ----
adminStockRouter.post('/stock-adjustments', h(async (req, res) => {
  const b = z.object({
    materialId: z.number().int().positive(),
    delta: z.number().refine((v) => v !== 0, 'Selisih tidak boleh 0.'),
    alasan: z.string().trim().min(1, 'Alasan wajib diisi.').max(255),
  }).parse(req.body)
  const data = await withActor(req.user!.id, null, async (tx) => {
    const [m] = await q<{ onHand: number }[]>(tx, Prisma.sql`
      SELECT on_hand::float8 AS on_hand FROM materials WHERE id = ${b.materialId} FOR UPDATE`)
    if (!m) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Bahan tidak ditemukan.')
    if (req.user!.role !== 'owner' && Math.abs(b.delta) > 0.1 * m.onHand) {
      throw new AppError(403, 'DILARANG', 'Penyesuaian lebih dari 10% stok hanya boleh dilakukan owner.')
    }
    await tx.$executeRaw`SELECT fn_adjust_stock(${b.materialId}::int, ${b.delta}::numeric, ${b.alasan}::text)`
    const [after] = await q(tx, Prisma.sql`
      SELECT id, kode, on_hand::float8 AS on_hand, reserved::float8 AS reserved FROM materials WHERE id = ${b.materialId}`)
    return after
  })
  res.status(201).json({ data })
}))

// ---- Panel bahan per pesanan ----
adminStockRouter.get('/orders/:kode/materials', h(async (req, res) => {
  const [o] = await read<{ id: number; bahanKhusus: boolean; status: string }[]>(Prisma.sql`
    SELECT id, bahan_khusus, status::text AS status FROM orders WHERE kode = ${String(req.params.kode)}`)
  if (!o) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pesanan tidak ditemukan.')
  const [kebutuhan, belumTerdaftar, reservasi, hpp] = await Promise.all([
    read(Prisma.sql`
      SELECT c.material_id, m.kode, m.nama, m.satuan::text AS satuan, c.butuh::float8 AS butuh,
             c.tersedia::float8 AS tersedia, c.kurang::float8 AS kurang
        FROM fn_check_availability(${o.id}::int) c JOIN materials m ON m.id = c.material_id ORDER BY m.kode`),
    read(Prisma.sql`SELECT order_item_id, size::text AS size, qty FROM fn_missing_base(${o.id}::int)`),
    read(Prisma.sql`
      SELECT sr.material_id, m.kode, m.nama, sr.qty::float8 AS qty, sr.status::text AS status, sr.updated_at
        FROM stock_reservations sr JOIN materials m ON m.id = sr.material_id WHERE sr.order_id = ${o.id} ORDER BY m.kode`),
    read<{ hppBahan: number }[]>(Prisma.sql`SELECT hpp_bahan FROM v_order_material_cost WHERE order_id = ${o.id}`),
  ])
  res.json({ data: { bahanKhusus: o.bahanKhusus, status: o.status, kebutuhan, belumTerdaftar, reservasi,
                     hppBahan: hpp[0]?.hppBahan ?? 0,
                     cukup: (kebutuhan as Row[]).every((k) => Number(k.kurang) === 0) && (belumTerdaftar as Row[]).length === 0 } })
}))

adminStockRouter.patch('/orders/:kode/special-material', h(async (req, res) => {
  const { bahanKhusus } = z.object({ bahanKhusus: z.boolean() }).parse(req.body)
  const out = await withActor(req.user!.id, null, async (tx) => {
    const [o] = await q<{ id: number; status: string }[]>(tx, Prisma.sql`
      SELECT id, status::text AS status FROM orders WHERE kode = ${String(req.params.kode)} FOR UPDATE`)
    if (!o) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pesanan tidak ditemukan.')
    if (!['pending', 'perlu_klarifikasi', 'menunggu_pembayaran', 'menunggu_verifikasi'].includes(o.status)) {
      throw new AppError(409, 'SUDAH_DIPROSES', 'Bahan khusus hanya bisa diubah sebelum pesanan diproses.')
    }
    await tx.$executeRaw`UPDATE orders SET bahan_khusus = ${bahanKhusus}, updated_at = now() WHERE id = ${o.id}`
    return { kode: String(req.params.kode), bahanKhusus }
  })
  res.json({ data: out })
}))

// ---------------------------------------------------------------------------
// Owner (mount di /api/owner)
// ---------------------------------------------------------------------------
export const ownerStockRouter = Router()
ownerStockRouter.use('/reports/inventory', requireRole('owner'))

ownerStockRouter.get('/reports/inventory', h(async (_req, res) => {
  const [nilai, pemakaian, hpp] = await Promise.all([
    read(Prisma.sql`SELECT kelompok::text AS kelompok, jumlah_bahan::int AS jumlah_bahan, nilai FROM v_inventory_value ORDER BY kelompok`),
    read(Prisma.sql`
      SELECT date_trunc('month', sm.waktu)::date AS bulan, m.kelompok::text AS kelompok,
             sum(sm.qty * COALESCE(sm.harga_satuan, 0))::bigint AS nilai
        FROM stock_movements sm JOIN materials m ON m.id = sm.material_id
       WHERE sm.jenis = 'pemakaian' GROUP BY 1, 2 ORDER BY 1, 2`),
    read(Prisma.sql`
      SELECT o.kode, c.hpp_bahan, COALESCE(o.harga_final, o.estimasi_total) AS total
        FROM v_order_material_cost c JOIN orders o ON o.id = c.order_id ORDER BY o.created_at DESC LIMIT 50`),
  ])
  res.json({ data: { nilaiPersediaan: nilai, pemakaianBulanan: pemakaian, hppPerPesanan: hpp } })
}))
