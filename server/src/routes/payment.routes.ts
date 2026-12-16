// Modul pembayaran (role C): tagihan, QRIS dinamis, bukti bayar, verifikasi, refund, kanal, pengaturan.
// Kontrak: docs/prd-backend.md §9.3–§9.5. Semua aturan uang ada di fungsi/trigger database (schema.sql);
// route ini hanya memeriksa hak akses, memvalidasi input, lalu memanggil fungsi tersebut.
import crypto from 'node:crypto'
import { Router, type Request } from 'express'
import { Prisma } from '@prisma/client'
import { z } from 'zod'
import { AppError } from '../lib/errors'
import { h, intParam, q, read, withActor, type Row } from '../lib/db'
import {
  PROOF_BUCKET, PROOF_MAX_BYTES, PROOF_MIMES, QRIS_BUCKET,
  createReadUrl, createUploadUrl, fileInfo, publicUrl, storageConfigured,
} from '../lib/storage'
import { requireAuth, requireRole } from '../middleware/auth'

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

// ---------------------------------------------------------------------------
// Bantuan bersama
// ---------------------------------------------------------------------------
interface OrderRow { id: number; kode: string; userId: number; status: string; total: number }

/** Muat pesanan dan pastikan pemanggil berhak: pemilik pesanan, admin, atau owner. Bukan pemilik → 403. */
async function loadOrder(req: Request, kode: string): Promise<OrderRow> {
  const rows = await read<OrderRow[]>(Prisma.sql`
    SELECT id, kode, user_id, status::text AS status, COALESCE(harga_final, estimasi_total) AS total
      FROM orders WHERE kode = ${kode}`)
  const order = rows[0]
  if (!order) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pesanan tidak ditemukan.')
  const u = req.user!
  if (u.role === 'customer' && order.userId !== u.id) {
    throw new AppError(403, 'DILARANG', 'Pesanan ini bukan milik Anda.')
  }
  return order
}

const INVOICE_COLS = Prisma.sql`
  i.id, i.no, i.tahap::text AS tahap, i.nominal_dasar, i.kode_unik, i.nominal_tagihan,
  i.status::text AS status, i.jatuh_tempo, i.diperpanjang, i.lunas_pada, i.dibuat_pada`

const PAYMENT_COLS = Prisma.sql`
  p.id, p.invoice_id, p.account_id, pa.nama AS kanal, pa.metode::text AS kanal_metode, p.bukti_nama, p.bukti_mime,
  p.status::text AS status, p.nominal_diterima, p.alasan, p.catatan, p.diajukan_pada, p.diproses_pada,
  p.diproses_oleh, us.nama AS diproses_oleh_nama`

async function openInvoice(orderId: number) {
  const rows = await read(Prisma.sql`SELECT ${INVOICE_COLS} FROM invoices i WHERE i.order_id = ${orderId} AND i.status = 'terbuka'`)
  return rows[0] ?? null
}

const dateRange = (col: Prisma.Sql, from?: unknown, to?: unknown) => {
  const parts: Prisma.Sql[] = []
  const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
  if (from !== undefined) parts.push(Prisma.sql`${col} >= ${d.parse(from)}::date`)
  if (to !== undefined) parts.push(Prisma.sql`${col} < (${d.parse(to)}::date + 1)`)
  return parts
}
const where = (parts: Prisma.Sql[]) => (parts.length ? Prisma.sql`WHERE ${Prisma.join(parts, ' AND ')}` : Prisma.empty)

// ---------------------------------------------------------------------------
// Customer (mount di /api)
// ---------------------------------------------------------------------------
export const customerPaymentRouter = Router()

// Kanal pembayaran aktif. qris_payload tidak pernah dikirim ke customer.
customerPaymentRouter.get('/payment-accounts', h(async (_req, res) => {
  const rows = await read(Prisma.sql`
    SELECT id, metode::text AS metode, nama, nomor, atas_nama, gambar_url,
           (qris_payload IS NOT NULL) AS punya_qris_dinamis, urutan
      FROM payment_accounts WHERE aktif ORDER BY urutan, id`)
  res.json({ data: rows })
}))

customerPaymentRouter.get('/orders/:kode/invoice', requireAuth, h(async (req, res) => {
  const order = await loadOrder(req, String(req.params.kode))
  const [invoices, payments, summary, settings, refunds] = await Promise.all([
    read(Prisma.sql`SELECT ${INVOICE_COLS} FROM invoices i WHERE i.order_id = ${order.id} ORDER BY i.dibuat_pada`),
    read(Prisma.sql`
      SELECT ${PAYMENT_COLS}, i.no AS invoice_no, i.tahap::text AS tahap, i.nominal_tagihan FROM payments p
        JOIN invoices i ON i.id = p.invoice_id
        JOIN payment_accounts pa ON pa.id = p.account_id
        LEFT JOIN users us ON us.id = p.diproses_oleh
       WHERE i.order_id = ${order.id} ORDER BY p.diajukan_pada DESC`),
    read<Row[]>(Prisma.sql`
      SELECT total, total_diterima, total_refund, sisa, status_bayar,
             (SELECT max(lunas_pada) FROM invoices WHERE order_id = ${order.id} AND status = 'lunas') AS lunas_terakhir
        FROM v_order_payment WHERE order_id = ${order.id}`),
    read<{ dpPersen: number; minimalDp: number; batasBayarJam: number }[]>(Prisma.sql`
      SELECT COALESCE(fn_setting('dp_persen'), '50')::int AS dp_persen, COALESCE(fn_setting('minimal_dp'), '0')::int AS minimal_dp,
             COALESCE(fn_setting('batas_bayar_jam'), '24')::int AS batas_bayar_jam`),
    read(Prisma.sql`
      SELECT r.id, r.jumlah, r.alasan, r.tujuan, r.waktu, u.nama AS dibuat_oleh_nama
        FROM refunds r LEFT JOIN users u ON u.id = r.dibuat_oleh WHERE r.order_id = ${order.id} ORDER BY r.waktu DESC`),
  ])
  const terbuka = (invoices as Row[]).find((i) => i.status === 'terbuka') ?? null
  const opsiDp = Boolean(terbuka && ['penuh', 'dp'].includes(String(terbuka.tahap)) && order.total >= settings[0].minimalDp)
  const ring = summary[0] ?? null
  const lunasPada = ring && ring.statusBayar === 'lunas' ? ring.lunasTerakhir : null
  res.json({ data: { order: { kode: order.kode, status: order.status, total: order.total, lunasPada }, tagihanTerbuka: terbuka,
                     tagihan: invoices, pembayaran: payments, refund: refunds, ringkasan: ring, pengaturan: settings[0], opsiDp } })
}))

customerPaymentRouter.patch('/orders/:kode/invoice/term', requireAuth, h(async (req, res) => {
  const { termin } = z.object({ termin: z.enum(['penuh', 'dp']) }).parse(req.body)
  const order = await loadOrder(req, String(req.params.kode))
  const inv = await withActor(req.user!.id, null, (tx) =>
    q(tx, Prisma.sql`SELECT no, tahap::text AS tahap, nominal_dasar, kode_unik, nominal_tagihan, jatuh_tempo
                       FROM fn_change_term(${order.id}::int, ${termin}::invoice_stage)`))
  res.json({ data: inv[0] })
}))

customerPaymentRouter.get('/orders/:kode/invoice/qris', requireAuth, h(async (req, res) => {
  const accountId = intParam(String(req.query.account_id ?? ''), 'account_id')
  const order = await loadOrder(req, String(req.params.kode))
  const inv = await openInvoice(order.id)
  if (!inv) throw new AppError(404, 'TAGIHAN_TIDAK_ADA', 'Tidak ada tagihan terbuka untuk pesanan ini.')
  const rows = await read<{ payload: string | null; gambarUrl: string | null }[]>(Prisma.sql`
    SELECT fn_invoice_qris(${inv.id as number}::int, ${accountId}::int) AS payload,
           (SELECT gambar_url FROM payment_accounts WHERE id = ${accountId}) AS gambar_url`)
  res.json({ data: { ...rows[0], nominalTagihan: inv.nominalTagihan, invoiceNo: inv.no } })
}))

customerPaymentRouter.post('/orders/:kode/payments/upload-url', requireAuth, h(async (req, res) => {
  const body = z.object({
    fileName: z.string().min(1).max(150),
    mime: z.enum(PROOF_MIMES),
    size: z.number().int().positive().max(PROOF_MAX_BYTES, 'Ukuran file maksimal 5 MB.'),
  }).parse(req.body)
  const order = await loadOrder(req, String(req.params.kode))
  if (!(await openInvoice(order.id))) throw new AppError(404, 'TAGIHAN_TIDAK_ADA', 'Tidak ada tagihan terbuka untuk pesanan ini.')
  const path = `orders/${order.kode}/${crypto.randomUUID()}.${EXT[body.mime]}`
  res.json({ data: await createUploadUrl(PROOF_BUCKET, path) })
}))

customerPaymentRouter.post('/orders/:kode/payments', requireAuth, h(async (req, res) => {
  const body = z.object({
    accountId: z.number().int().positive(),
    path: z.string().min(1).max(255),
    fileName: z.string().min(1).max(150),
    mime: z.enum(PROOF_MIMES),
  }).parse(req.body)
  const order = await loadOrder(req, String(req.params.kode))
  if (!body.path.startsWith(`orders/${order.kode}/`) || body.path.includes('..')) {
    throw new AppError(422, 'VALIDASI', 'Lokasi file bukti tidak sesuai pesanan ini.')
  }
  if (storageConfigured()) {
    const info = await fileInfo(PROOF_BUCKET, body.path)
    if (!info) throw new AppError(422, 'VALIDASI', 'File bukti belum terunggah.')
    if (info.size > PROOF_MAX_BYTES) throw new AppError(422, 'VALIDASI', 'Ukuran file maksimal 5 MB.')
  } else if (process.env.NODE_ENV === 'production') {
    throw new AppError(503, 'STORAGE_BELUM_DIATUR', 'Penyimpanan file belum dikonfigurasi.')
  }
  const result = await withActor(req.user!.id, null, async (tx) => {
    const inv = await q<{ id: number }[]>(tx, Prisma.sql`
      SELECT id FROM invoices WHERE order_id = ${order.id} AND status = 'terbuka' FOR UPDATE`)
    if (!inv[0]) throw new AppError(404, 'TAGIHAN_TIDAK_ADA', 'Tidak ada tagihan terbuka untuk pesanan ini.')
    const acc = await q(tx, Prisma.sql`SELECT id FROM payment_accounts WHERE id = ${body.accountId} AND aktif`)
    if (!acc[0]) throw new AppError(422, 'KANAL_TIDAK_VALID', 'Kanal pembayaran tidak tersedia.')
    const pay = await q(tx, Prisma.sql`
      INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)
      VALUES (${inv[0].id}, ${body.accountId}, ${body.path}, ${body.fileName}, ${body.mime})
      RETURNING id, status::text AS status, diajukan_pada`)
    const st = await q<{ status: string }[]>(tx, Prisma.sql`SELECT status::text AS status FROM orders WHERE id = ${order.id}`)
    return { pembayaran: pay[0], statusPesanan: st[0].status }
  })
  res.status(201).json({ data: result })
}))

customerPaymentRouter.get('/payments/:id/proof', requireAuth, h(async (req, res) => {
  const id = intParam(req.params.id)
  const rows = await read<{ buktiUrl: string; userId: number }[]>(Prisma.sql`
    SELECT p.bukti_url, o.user_id FROM payments p
      JOIN invoices i ON i.id = p.invoice_id JOIN orders o ON o.id = i.order_id WHERE p.id = ${id}`)
  if (!rows[0]) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pembayaran tidak ditemukan.')
  if (req.user!.role === 'customer' && rows[0].userId !== req.user!.id) {
    throw new AppError(403, 'DILARANG', 'Bukti ini bukan milik Anda.')
  }
  res.json({ data: { url: await createReadUrl(PROOF_BUCKET, rows[0].buktiUrl, 300) } })
}))

// ---------------------------------------------------------------------------
// Admin (mount di /api/admin)
// ---------------------------------------------------------------------------
export const adminPaymentRouter = Router()
adminPaymentRouter.use('/payments', requireRole('admin', 'owner'))
adminPaymentRouter.use('/invoices', requireRole('admin', 'owner'))

function paymentFilters(query: Request['query']) {
  const parts = dateRange(Prisma.sql`p.diajukan_pada`, query.from, query.to)
  if (query.status !== undefined) {
    parts.push(Prisma.sql`p.status = ${z.enum(['menunggu', 'diterima', 'ditolak']).parse(query.status)}::payment_status`)
  }
  if (query.accountId !== undefined) parts.push(Prisma.sql`p.account_id = ${intParam(String(query.accountId), 'accountId')}`)
  return Prisma.sql`
    SELECT ${PAYMENT_COLS}, i.no AS invoice_no, i.tahap::text AS tahap, i.nominal_tagihan,
           o.kode AS order_kode, o.status::text AS order_status, cu.nama AS pelanggan
      FROM payments p
      JOIN invoices i ON i.id = p.invoice_id
      JOIN orders o ON o.id = i.order_id
      JOIN users cu ON cu.id = o.user_id
      JOIN payment_accounts pa ON pa.id = p.account_id
      LEFT JOIN users us ON us.id = p.diproses_oleh
     ${where(parts)}
     ORDER BY p.diajukan_pada DESC`
}

adminPaymentRouter.get('/payments/queue', h(async (_req, res) => {
  const rows = await read(Prisma.sql`
    SELECT payment_id, invoice_no, tahap::text AS tahap, order_kode, pelanggan, nominal_tagihan, kanal,
           diajukan_pada, floor(extract(epoch FROM umur_antrean) / 60)::int AS umur_menit
      FROM v_payment_queue ORDER BY diajukan_pada`)
  res.json({ data: rows })
}))

adminPaymentRouter.get('/payments/summary', h(async (_req, res) => {
  const [s] = await read(Prisma.sql`
    SELECT (SELECT count(*)::int FROM payments WHERE status = 'menunggu') AS antrean,
           (SELECT COALESCE(sum(nominal_diterima), 0)::bigint FROM payments
             WHERE status = 'diterima' AND diproses_pada::date = current_date) AS diterima_hari_ini,
           (SELECT COALESCE(sum(sisa), 0)::bigint FROM v_receivables) AS piutang,
           (SELECT count(*)::int FROM v_receivables WHERE terlambat) AS piutang_terlambat,
           (SELECT COALESCE(sum(nominal_diterima), 0)::bigint FROM payments
             WHERE status = 'diterima' AND date_trunc('month', diproses_pada) = date_trunc('month', now())) AS diterima_bulan_ini,
           (SELECT COALESCE(json_agg(json_build_object('kode', o.kode, 'customerNama', u.nama, 'jatuhTempo', i.jatuh_tempo) ORDER BY i.jatuh_tempo), '[]')
              FROM invoices i JOIN orders o ON o.id = i.order_id JOIN users u ON u.id = o.user_id
             WHERE i.status = 'terbuka' AND o.status = 'menunggu_pembayaran' AND i.jatuh_tempo < now() + interval '6 hours') AS segera_jatuh_tempo`)
  res.json({ data: s })
}))

adminPaymentRouter.get('/payments/export.csv', h(async (req, res) => {
  const rows = await read<Row[]>(paymentFilters(req.query))
  const cols = ['id', 'diajukanPada', 'orderKode', 'invoiceNo', 'tahap', 'pelanggan', 'kanal', 'nominalTagihan',
                'nominalDiterima', 'status', 'alasan', 'catatan', 'diprosesPada', 'diprosesOlehNama']
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
  res.setHeader('Content-Type', 'text/csv; charset=utf-8')
  res.setHeader('Content-Disposition', `attachment; filename="pembayaran-${new Date().toISOString().slice(0, 10)}.csv"`)
  res.send('﻿' + csv)
}))

adminPaymentRouter.get('/payments', h(async (req, res) => {
  res.json({ data: await read(paymentFilters(req.query)) })
}))

adminPaymentRouter.patch('/payments/:id/verify', h(async (req, res) => {
  const id = intParam(req.params.id)
  const body = z.object({
    nominalDiterima: z.number().int().positive(),
    paksa: z.boolean().optional().default(false),
    catatan: z.string().max(500).optional(),
  }).parse(req.body)
  const data = await withActor(req.user!.id, body.catatan ?? 'Pembayaran diverifikasi', async (tx) => {
    const inv = await q(tx, Prisma.sql`
      SELECT no, tahap::text AS tahap, status::text AS status, nominal_tagihan, order_id
        FROM fn_verify_payment(${id}::int, ${body.nominalDiterima}::int, ${body.paksa}, ${body.catatan ?? null}::text)`)
    const order = await q(tx, Prisma.sql`SELECT kode, status::text AS status FROM orders WHERE id = ${inv[0].orderId as number}`)
    const next = await q(tx, Prisma.sql`
      SELECT no, nominal_tagihan, jatuh_tempo FROM invoices WHERE order_id = ${inv[0].orderId as number} AND status = 'terbuka'`)
    return { tagihan: inv[0], pesanan: order[0], tagihanBerikutnya: next[0] ?? null }
  })
  res.json({ data })
}))

adminPaymentRouter.patch('/payments/:id/reject', h(async (req, res) => {
  const id = intParam(req.params.id)
  const { alasan } = z.object({ alasan: z.string().trim().min(1, 'Alasan wajib diisi.').max(500) }).parse(req.body)
  await withActor(req.user!.id, `Bukti ditolak: ${alasan}`, (tx) => tx.$executeRaw`SELECT fn_reject_payment(${id}::int, ${alasan}::text)`)
  res.json({ data: { id, status: 'ditolak' } })
}))

adminPaymentRouter.patch('/invoices/:no/extend', h(async (req, res) => {
  const { jam } = z.object({ jam: z.union([z.literal(6), z.literal(24), z.literal(48)]) }).parse(req.body)
  const inv = await withActor(req.user!.id, null, (tx) =>
    q(tx, Prisma.sql`SELECT no, jatuh_tempo, diperpanjang FROM fn_extend_invoice(${String(req.params.no)}::varchar, ${jam}::int)`))
  res.json({ data: inv[0] })
}))

// ---------------------------------------------------------------------------
// Owner (mount di /api/owner)
// ---------------------------------------------------------------------------
export const ownerPaymentRouter = Router()
// Daftar refund boleh dilihat admin (tab Refund di halaman Pembayaran); mencatat refund tetap khusus owner.
ownerPaymentRouter.get('/refunds', requireRole('admin', 'owner'))
ownerPaymentRouter.get('/refunds/candidates', requireRole('admin', 'owner'))
ownerPaymentRouter.post('/refunds', requireRole('owner'))
for (const p of ['/payment-accounts', '/payment-settings', '/reports/cash']) {
  ownerPaymentRouter.use(p, requireRole('owner'))
}

ownerPaymentRouter.get('/refunds/candidates', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`
    SELECT vp.kode AS order_kode, vp.total, vp.total_diterima, vp.total_refund,
           vp.total_diterima - vp.total_refund AS bisa_direfund, u.nama AS pelanggan
      FROM v_order_payment vp JOIN orders o ON o.id = vp.order_id JOIN users u ON u.id = o.user_id
     WHERE o.status = 'dibatalkan' AND vp.total_diterima > vp.total_refund
     ORDER BY o.updated_at DESC`) })
}))

ownerPaymentRouter.get('/refunds', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`
    SELECT r.id, o.kode AS order_kode, r.jumlah, r.alasan, r.tujuan, r.waktu, u.nama AS dibuat_oleh_nama
      FROM refunds r JOIN orders o ON o.id = r.order_id LEFT JOIN users u ON u.id = r.dibuat_oleh
     ORDER BY r.waktu DESC`) })
}))

ownerPaymentRouter.post('/refunds', h(async (req, res) => {
  const body = z.object({
    orderKode: z.string().min(1),
    jumlah: z.number().int().positive(),
    alasan: z.string().trim().min(1).max(500),
    tujuan: z.string().trim().min(1).max(150).optional().default('Rekening pelanggan'),
  }).parse(req.body)
  const row = await withActor(req.user!.id, null, (tx) => q(tx, Prisma.sql`
    INSERT INTO refunds(order_id, jumlah, alasan, tujuan, dibuat_oleh)
    SELECT id, ${body.jumlah}, ${body.alasan}, ${body.tujuan}, ${req.user!.id} FROM orders WHERE kode = ${body.orderKode}
    RETURNING id, jumlah, waktu`))
  if (!row[0]) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Pesanan tidak ditemukan.')
  res.status(201).json({ data: row[0] })
}))

// Kanal pembayaran (owner melihat qris_payload karena dia yang mengisinya)
const ACCOUNT_COLS = Prisma.sql`id, metode::text AS metode, nama, nomor, atas_nama, gambar_url, qris_payload, aktif, urutan`
const accountBody = z.object({
  metode: z.enum(['bank', 'qris', 'ewallet']),
  nama: z.string().trim().min(1).max(60),
  nomor: z.string().trim().max(40).nullish(),
  atasNama: z.string().trim().max(100).nullish(),
  gambarUrl: z.string().max(255).nullish(),
  qrisPayload: z.string().trim().max(512).nullish(),
  aktif: z.boolean().optional(),
  urutan: z.number().int().optional(),
})

async function validateQris(payload: string | null | undefined) {
  if (payload) await read(Prisma.sql`SELECT fn_qris_dynamic(${payload}::text, 10000)`) // lempar QRIS_TIDAK_VALID bila salah
}

ownerPaymentRouter.get('/payment-accounts', h(async (_req, res) => {
  res.json({ data: await read(Prisma.sql`SELECT ${ACCOUNT_COLS} FROM payment_accounts ORDER BY urutan, id`) })
}))

ownerPaymentRouter.post('/payment-accounts', h(async (req, res) => {
  const b = accountBody.parse(req.body)
  await validateQris(b.qrisPayload)
  const row = await withActor(req.user!.id, null, (tx) => q(tx, Prisma.sql`
    INSERT INTO payment_accounts(metode, nama, nomor, atas_nama, gambar_url, qris_payload, aktif, urutan)
    VALUES (${b.metode}::payment_method, ${b.nama}, ${b.nomor ?? null}, ${b.atasNama ?? null}, ${b.gambarUrl ?? null},
            ${b.qrisPayload ?? null}, ${b.aktif ?? true}, ${b.urutan ?? 0})
    RETURNING ${ACCOUNT_COLS}`))
  res.status(201).json({ data: row[0] })
}))

ownerPaymentRouter.patch('/payment-accounts/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  const b = accountBody.partial().parse(req.body)
  await validateQris(b.qrisPayload)
  const row = await withActor(req.user!.id, null, async (tx) => {
    const cur = await q<Row[]>(tx, Prisma.sql`SELECT ${ACCOUNT_COLS} FROM payment_accounts WHERE id = ${id} FOR UPDATE`)
    if (!cur[0]) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Kanal tidak ditemukan.')
    const m = { ...cur[0], ...Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined)) } as Row
    const out = await q(tx, Prisma.sql`
      UPDATE payment_accounts SET metode = ${m.metode as string}::payment_method, nama = ${m.nama as string},
             nomor = ${(m.nomor as string) ?? null}, atas_nama = ${(m.atasNama as string) ?? null},
             gambar_url = ${(m.gambarUrl as string) ?? null}, qris_payload = ${(m.qrisPayload as string) ?? null},
             aktif = ${m.aktif as boolean}, urutan = ${m.urutan as number}
       WHERE id = ${id} RETURNING ${ACCOUNT_COLS}`)
    const aktif = await q<{ n: number }[]>(tx, Prisma.sql`SELECT count(*)::int AS n FROM payment_accounts WHERE aktif`)
    if (aktif[0].n === 0) throw new AppError(422, 'KANAL_TIDAK_VALID', 'Minimal harus ada satu kanal pembayaran aktif.')
    return out
  })
  res.json({ data: row[0] })
}))

ownerPaymentRouter.delete('/payment-accounts/:id', h(async (req, res) => {
  const id = intParam(req.params.id)
  await withActor(req.user!.id, null, async (tx) => {
    const used = await q<{ n: number }[]>(tx, Prisma.sql`SELECT count(*)::int AS n FROM payments WHERE account_id = ${id}`)
    if (used[0].n > 0) throw new AppError(409, 'MASIH_DIPAKAI', 'Kanal sudah dipakai pembayaran. Nonaktifkan saja.')
    const del = await tx.$executeRaw`DELETE FROM payment_accounts WHERE id = ${id}`
    if (del === 0) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Kanal tidak ditemukan.')
    const aktif = await q<{ n: number }[]>(tx, Prisma.sql`SELECT count(*)::int AS n FROM payment_accounts WHERE aktif`)
    if (aktif[0].n === 0) throw new AppError(422, 'KANAL_TIDAK_VALID', 'Minimal harus ada satu kanal pembayaran aktif.')
  })
  res.status(204).end()
}))

ownerPaymentRouter.get('/payment-accounts/:id/qris-preview', h(async (req, res) => {
  const id = intParam(req.params.id)
  const rows = await read<{ payload: string | null }[]>(Prisma.sql`
    SELECT CASE WHEN qris_payload IS NULL THEN NULL ELSE fn_qris_dynamic(qris_payload, 10000) END AS payload
      FROM payment_accounts WHERE id = ${id}`)
  if (!rows[0]) throw new AppError(404, 'TIDAK_DITEMUKAN', 'Kanal tidak ditemukan.')
  res.json({ data: { nominal: 10000, payload: rows[0].payload } })
}))

// Unggah gambar QR statis kanal ke bucket publik payment-qris
ownerPaymentRouter.post('/payment-accounts/:id/image-upload-url', h(async (req, res) => {
  const id = intParam(req.params.id)
  z.object({ mime: z.literal('image/png').or(z.literal('image/jpeg')) }).parse(req.body)
  const ext = req.body.mime === 'image/png' ? 'png' : 'jpg'
  const up = await createUploadUrl(QRIS_BUCKET, `accounts/${id}/${crypto.randomUUID()}.${ext}`)
  res.json({ data: { ...up, publicUrl: publicUrl(QRIS_BUCKET, up.path) } })
}))

const PAYMENT_SETTING_KEYS = ['batas_bayar_jam', 'dp_persen', 'minimal_dp', 'pelunasan_hari', 'maks_perpanjang', 'mode_cek_stok'] as const

ownerPaymentRouter.get('/payment-settings', h(async (_req, res) => {
  const rows = await read<{ key: string; value: string }[]>(Prisma.sql`
    SELECT key, value FROM store_settings WHERE key IN (${Prisma.join([...PAYMENT_SETTING_KEYS])})`)
  const s = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  res.json({ data: {
    batasBayarJam: Number(s.batas_bayar_jam), dpPersen: Number(s.dp_persen), minimalDp: Number(s.minimal_dp),
    pelunasanHari: Number(s.pelunasan_hari), maksPerpanjang: Number(s.maks_perpanjang), modeCekStok: s.mode_cek_stok,
  } })
}))

ownerPaymentRouter.put('/payment-settings', h(async (req, res) => {
  const b = z.object({
    batasBayarJam: z.number().int().min(1).max(168),
    dpPersen: z.number().int().min(10).max(90),
    minimalDp: z.number().int().min(0),
    pelunasanHari: z.number().int().min(1).max(60),
    maksPerpanjang: z.number().int().min(0).max(3),
    modeCekStok: z.enum(['peringatan', 'tolak']),
  }).partial().parse(req.body)
  const map: Record<string, string | number | undefined> = {
    batas_bayar_jam: b.batasBayarJam, dp_persen: b.dpPersen, minimal_dp: b.minimalDp,
    pelunasan_hari: b.pelunasanHari, maks_perpanjang: b.maksPerpanjang, mode_cek_stok: b.modeCekStok,
  }
  await withActor(req.user!.id, null, async (tx) => {
    for (const [key, value] of Object.entries(map)) {
      if (value === undefined) continue
      await tx.$executeRaw`INSERT INTO store_settings(key, value) VALUES (${key}, ${String(value)})
                           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`
    }
  })
  res.json({ data: { ok: true } })
}))

ownerPaymentRouter.get('/reports/cash', h(async (req, res) => {
  const parts = dateRange(Prisma.sql`tanggal`, req.query.from, req.query.to)
  const harian = await read<Row[]>(Prisma.sql`
    SELECT tanggal, kas_masuk::bigint AS kas_masuk, refund::bigint AS refund, pengeluaran::bigint AS pengeluaran
      FROM v_cash_daily ${where(parts)} ORDER BY tanggal`)
  const sum = (k: string) => harian.reduce((s, r) => s + Number(r[k] ?? 0), 0)
  const piutang = await read(Prisma.sql`
    SELECT kode, status::text AS status, total, total_diterima, sisa, invoice_no, jatuh_tempo, terlambat
      FROM v_receivables ORDER BY jatuh_tempo NULLS LAST`)
  const total = { kasMasuk: sum('kasMasuk'), refund: sum('refund'), pengeluaran: sum('pengeluaran') }
  // Rincian transaksi pada rentang yang sama dengan v_cash_daily (pembayaran diterima, refund, pengeluaran).
  const tx = dateRange(Prisma.sql`x.tanggal`, req.query.from, req.query.to)
  const transaksi = await read(Prisma.sql`
    SELECT * FROM (
      SELECT 'pay-' || p.id AS id, p.id AS ref_id, p.diproses_pada::date AS tanggal, p.diproses_pada AS waktu, 'pemasukan' AS jenis,
             (CASE i.tahap WHEN 'dp' THEN 'DP ' WHEN 'pelunasan' THEN 'Pelunasan ' ELSE 'Pembayaran ' END)
               || o.kode || ' (' || i.no || ')' AS deskripsi,
             p.nominal_diterima AS jumlah, 'pembayaran' AS sumber
        FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN orders o ON o.id = i.order_id
       WHERE p.status = 'diterima'
      UNION ALL
      SELECT 'ref-' || r.id, r.id, r.waktu::date, r.waktu, 'pengeluaran', 'Refund ' || o.kode, r.jumlah, 'refund'
        FROM refunds r JOIN orders o ON o.id = r.order_id
      UNION ALL
      SELECT 'exp-' || e.id, e.id, e.tanggal, e.created_at, 'pengeluaran', e.deskripsi, e.jumlah,
             CASE WHEN e.purchase_id IS NULL THEN 'pengeluaran' ELSE 'pembelian_bahan' END
        FROM expenses e
    ) x ${where(tx)} ORDER BY x.tanggal DESC, x.waktu DESC`)
  res.json({ data: { harian, total: { ...total, labaKotor: total.kasMasuk - total.refund - total.pengeluaran }, piutang, transaksi } })
}))
