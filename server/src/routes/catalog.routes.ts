import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { getQuote, getStoreSettingsMap } from '../services/orders.service'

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

const quoteSchema = z.object({
  product_id: z.number().int().positive(),
  fabric_id: z.number().int().positive(),
  technique_id: z.number().int().positive(),
  print_size_kode: z.string().min(1),
  sizes: sizesSchema,
})

router.get('/products', async (req, res, next) => {
  try {
    const kategori = typeof req.query.kategori === 'string' ? req.query.kategori.trim() : undefined
    const cari = typeof req.query.cari === 'string' ? req.query.cari.trim().toLowerCase() : undefined

    const products = await prisma.products.findMany({
      where: {
        aktif: true,
        ...(kategori ? { product_categories: { kode: kategori } } : {}),
      },
      include: { product_categories: true },
      orderBy: { id: 'asc' },
    })

    const filtered = cari ? products.filter((p) => p.nama.toLowerCase().includes(cari)) : products
    res.json({
      data: filtered.map((p) => ({
        ...p,
        kategori: p.product_categories.kode,
        kategori_nama: p.product_categories.nama,
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.get('/products/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    if (!Number.isInteger(id) || id <= 0) throw new AppError(400, 'INVALID_ID', 'ID produk tidak valid.')

    const product = await prisma.products.findUnique({
      where: { id },
      include: { product_categories: true },
    })
    if (!product) throw new AppError(404, 'PRODUCT_NOT_FOUND', 'Produk tidak ditemukan.')

    res.json({
      data: {
        ...product,
        kategori: product.product_categories.kode,
        kategori_nama: product.product_categories.nama,
      },
    })
  } catch (err) {
    next(err)
  }
})

router.get('/lookups', async (_req, res, next) => {
  try {
    const [categories, fabrics, techniques, print_sizes, discount_tiers, settings, portfolio] = await Promise.all([
      prisma.product_categories.findMany({ orderBy: { id: 'asc' } }),
      prisma.fabrics.findMany({
        where: { aktif: true },
        include: { fabric_categories: { include: { product_categories: true } } },
        orderBy: { id: 'asc' },
      }),
      prisma.print_techniques.findMany({
        where: { aktif: true },
        include: { technique_categories: { include: { product_categories: true } } },
        orderBy: { id: 'asc' },
      }),
      prisma.print_sizes.findMany(),
      prisma.discount_tiers.findMany({ orderBy: { min_qty: 'asc' } }),
      getStoreSettingsMap(),
      prisma.portfolio_items.findMany({
        include: { product_categories: true, fabrics: true, print_techniques: true },
        orderBy: { id: 'asc' },
      }),
    ])

    res.json({
      data: {
        categories,
        fabrics: fabrics.map((f) => ({
          id: f.id,
          nama: f.nama,
          tambahan: f.tambahan,
          deskripsi: f.deskripsi,
          aktif: f.aktif,
          kategori: f.fabric_categories.map((fc) => fc.product_categories.kode),
        })),
        techniques: techniques.map((t) => ({
          id: t.id,
          nama: t.nama,
          tambahan: t.tambahan,
          deskripsi: t.deskripsi,
          aktif: t.aktif,
          kategori: t.technique_categories.map((tc) => tc.product_categories.kode),
        })),
        print_sizes,
        discount_tiers: discount_tiers.map((t) => ({
          id: t.id,
          min_qty: t.min_qty,
          persen: t.persen === null ? null : Number(t.persen),
          catatan: t.catatan,
        })),
        settings,
        portfolio: portfolio.map((pf) => ({
          id: pf.id,
          judul: pf.judul,
          category_id: pf.category_id,
          kategori: pf.product_categories.kode,
          technique_id: pf.technique_id,
          teknik: pf.print_techniques?.nama ?? null,
          fabric_id: pf.fabric_id,
          bahan: pf.fabrics?.nama ?? null,
          jumlah: pf.jumlah,
          warna: pf.warna,
          gambar_url: pf.gambar_url,
        })),
      },
    })
  } catch (err) {
    next(err)
  }
})

router.get('/portfolio', async (_req, res, next) => {
  try {
    const items = await prisma.portfolio_items.findMany({
      include: { product_categories: true, fabrics: true, print_techniques: true },
      orderBy: { id: 'asc' },
    })
    res.json({
      data: items.map((pf) => ({
        id: pf.id,
        judul: pf.judul,
        category_id: pf.category_id,
        kategori: pf.product_categories.kode,
        technique_id: pf.technique_id,
        teknik: pf.print_techniques?.nama ?? null,
        fabric_id: pf.fabric_id,
        bahan: pf.fabrics?.nama ?? null,
        jumlah: pf.jumlah,
        warna: pf.warna,
        gambar_url: pf.gambar_url,
      })),
    })
  } catch (err) {
    next(err)
  }
})

router.get('/payment-accounts', async (_req, res, next) => {
  try {
    const [accounts, settings] = await Promise.all([
      prisma.payment_accounts.findMany({
        where: { aktif: true },
        orderBy: [{ urutan: 'asc' }, { id: 'asc' }],
      }),
      getStoreSettingsMap(),
    ])
    res.json({
      data: {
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
        settings: {
          batas_bayar_jam: settings.batas_bayar_jam,
          dp_persen: settings.dp_persen,
          minimal_dp: settings.minimal_dp,
          pelunasan_hari: settings.pelunasan_hari,
          kode_unik_maks: settings.kode_unik_maks,
          maks_perpanjang: settings.maks_perpanjang,
        },
      },
    })
  } catch (err) {
    next(err)
  }
})

router.post('/pricing/quote', async (req, res, next) => {
  try {
    const body = quoteSchema.parse(req.body)
    const { snapshot: _snapshot, ...estimate } = await getQuote(body)
    res.json({ data: estimate })
  } catch (err) {
    next(err)
  }
})

export default router
