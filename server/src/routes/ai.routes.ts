import { Router } from 'express'
import { z } from 'zod'
import { capability_type } from '@prisma/client'
import { prisma } from '../lib/prisma'
import { AppError } from '../lib/errors'
import { requireRole } from '../middleware/auth'
import { csvUpload } from '../middleware/upload'
import { proxyToAiService } from '../services/ai.service'

const router = Router()

// ---- Definitions (atribut & aspek per kategori) ----
router.get('/categories/:kode/definitions', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const cat = await prisma.product_categories.findUnique({ where: { kode: req.params.kode } })
    if (!cat) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan.')

    const [attributes, aspects] = await Promise.all([
      prisma.attribute_defs.findMany({ where: { category_id: cat.id }, orderBy: { id: 'asc' } }),
      prisma.aspect_defs.findMany({ where: { category_id: cat.id }, orderBy: { id: 'asc' } }),
    ])
    res.json({ data: { category: cat, attributes, aspects } })
  } catch (err) {
    next(err)
  }
})

// ---- Capabilities (view v_capabilities + CRUD production_capabilities) ----
interface CapabilityViewRow {
  category_id: number | null
  tipe: string
  nama: string
  tersedia: boolean
  asal: string
}

router.get('/capabilities', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const kategori = typeof req.query.kategori === 'string' && req.query.kategori ? req.query.kategori : null
    let categoryId: number | null = null
    if (kategori) {
      const cat = await prisma.product_categories.findUnique({ where: { kode: kategori } })
      if (!cat) throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Kategori tidak ditemukan.')
      categoryId = cat.id
    }

    const effective = await prisma.$queryRaw<CapabilityViewRow[]>`
      SELECT category_id, tipe::text AS tipe, nama, tersedia, asal
      FROM v_capabilities
      WHERE (${categoryId}::int IS NULL OR category_id = ${categoryId}::int OR category_id IS NULL)
      ORDER BY tipe, nama
    `

    const custom = await prisma.production_capabilities.findMany({
      where: categoryId ? { OR: [{ category_id: categoryId }, { category_id: null }] } : undefined,
      include: { product_categories: true },
      orderBy: { id: 'asc' },
    })

    res.json({ data: { effective, custom } })
  } catch (err) {
    next(err)
  }
})

const capabilitySchema = z.object({
  category_id: z.number().int().positive().nullable().optional(),
  tipe: z.nativeEnum(capability_type),
  nama: z.string().trim().min(1).max(80),
  tersedia: z.boolean().default(true),
  catatan: z.string().max(255).optional().nullable(),
})

router.post('/capabilities', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const body = capabilitySchema.parse(req.body)
    const created = await prisma.production_capabilities.create({
      data: {
        category_id: body.category_id ?? null,
        tipe: body.tipe,
        nama: body.nama,
        tersedia: body.tersedia,
        catatan: body.catatan ?? null,
      },
    })
    res.status(201).json({ data: created })
  } catch (err) {
    next(err)
  }
})

router.patch('/capabilities/:id', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = capabilitySchema.partial().parse(req.body)
    const updated = await prisma.production_capabilities.update({
      where: { id },
      data: { ...body, updated_at: new Date() },
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

router.delete('/capabilities/:id', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    await prisma.production_capabilities.delete({ where: { id: Number(req.params.id) } })
    res.json({ data: { ok: true } })
  } catch (err) {
    next(err)
  }
})

// ---- Recommendations & Feedback ----
const recommendationInputSchema = z.object({
  kategori: z.string().min(1),
  harga_min: z.number().int().positive(),
  harga_max: z.number().int().positive(),
  target_pasar: z.string().trim().min(1).max(255),
  sub_jenis: z.array(z.string()).optional().default([]),
}).refine((d) => d.harga_max >= d.harga_min, {
  message: 'harga_max harus lebih besar atau sama dengan harga_min',
  path: ['harga_max'],
})

router.post('/recommendations', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const body = recommendationInputSchema.parse(req.body)
    const proxied = await proxyToAiService('/recommend', {
      method: 'POST',
      body: { ...body, requested_by: req.user!.id },
    })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.get('/recommendations', requireRole('admin', 'owner'), async (_req, res, next) => {
  try {
    const rows = await prisma.recommendation_requests.findMany({
      include: { product_categories: true, recommendations: { orderBy: { peringkat: 'asc' } } },
      orderBy: { created_at: 'desc' },
      take: 50,
    })
    res.json({ data: rows })
  } catch (err) {
    next(err)
  }
})

router.get('/recommendations/:id', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const row = await prisma.recommendation_requests.findUnique({
      where: { id },
      include: {
        product_categories: true,
        recommendations: {
          include: {
            recommendation_warnings: { include: { aspect_defs: true } },
            recommendation_evidence: { include: { market_products: true } },
          },
          orderBy: { peringkat: 'asc' },
        },
        chat_messages: { orderBy: { created_at: 'asc' } },
      },
    })
    if (!row) throw new AppError(404, 'RECOMMENDATION_NOT_FOUND', 'Riwayat rekomendasi tidak ditemukan.')
    res.json({ data: row })
  } catch (err) {
    next(err)
  }
})

router.post('/recommendations/:id/chat', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const body = z.object({ pesan: z.string().trim().min(1) }).parse(req.body)
    const proxied = await proxyToAiService(`/recommendations/${req.params.id}/chat`, {
      method: 'POST',
      body: { ...body, user_id: req.user!.id },
    })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.post('/recommendations/:id/feedback', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const id = Number(req.params.id)
    const body = z
      .object({
        feedback_skor: z.number().int().min(1).max(5),
        feedback_komentar: z.string().max(1000).optional().nullable(),
      })
      .parse(req.body)

    const updated = await prisma.recommendations.update({
      where: { id },
      data: {
        feedback_skor: body.feedback_skor,
        feedback_komentar: body.feedback_komentar ?? null,
      },
    })
    res.json({ data: updated })
  } catch (err) {
    next(err)
  }
})

// ---- Summary, Market Data, Validation, Pipeline Proxy ----
router.get('/summary', requireRole('admin', 'owner'), async (_req, res, next) => {
  try {
    const proxied = await proxyToAiService('/summary')
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.get('/market/products', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const kategori = typeof req.query.kategori === 'string' && req.query.kategori ? req.query.kategori : undefined
    const products = await prisma.market_products.findMany({
      where: kategori ? { product_categories: { kode: kategori } } : undefined,
      include: { product_categories: true, market_sources: true },
      orderBy: { last_seen_at: 'desc' },
      take: 200,
    })
    res.json({ data: products })
  } catch (err) {
    next(err)
  }
})

router.post('/market/products', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const proxied = await proxyToAiService('/market/products', { method: 'POST', body: req.body })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.post('/market/import', requireRole('admin', 'owner'), csvUpload.single('file'), async (req, res, next) => {
  try {
    const csvContent = req.file ? req.file.buffer.toString('utf-8') : req.body?.csv
    if (!csvContent) throw new AppError(400, 'CSV_REQUIRED', 'File CSV atau konten CSV wajib diisi.')
    const proxied = await proxyToAiService('/market/import', {
      method: 'POST',
      body: { csv: csvContent, kategori: req.body?.kategori },
    })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.get('/validation/sample', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''
    const proxied = await proxyToAiService(`/validation/sample${qs}`)
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.post('/validation/labels', requireRole('admin', 'owner'), async (req, res, next) => {
  try {
    const proxied = await proxyToAiService('/validation/labels', {
      method: 'POST',
      body: { ...req.body, annotator_id: req.user!.id },
    })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.get('/validation/metrics', requireRole('admin', 'owner'), async (_req, res, next) => {
  try {
    const proxied = await proxyToAiService('/validation/metrics')
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.post('/pipeline/run', requireRole('owner'), async (req, res, next) => {
  try {
    const proxied = await proxyToAiService('/pipeline/run', {
      method: 'POST',
      body: { ...req.body, triggered_by: req.user!.id },
    })
    res.status(proxied.status).json(proxied.body)
  } catch (err) {
    next(err)
  }
})

router.get('/pipeline/runs', requireRole('owner'), async (_req, res, next) => {
  try {
    const runs = await prisma.pipeline_runs.findMany({
      include: { product_categories: true },
      orderBy: { started_at: 'desc' },
      take: 50,
    })
    res.json({ data: runs })
  } catch (err) {
    next(err)
  }
})

export default router
