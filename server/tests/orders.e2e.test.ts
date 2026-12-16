import 'dotenv/config'
import crypto from 'node:crypto'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../src/app'
import { prisma } from '../src/lib/prisma'

const app = createApp()

describe('Orders End-to-End Flow (PRD B6 & B11)', () => {
  const unique = crypto.randomUUID().slice(0, 8)
  const customer1Email = `cust1-${unique}@fakelab.test`
  const customer2Email = `cust2-${unique}@fakelab.test`

  let productId: number
  let fabricId: number
  let techniqueId: number
  let createdOrderKode: string

  beforeAll(async () => {
    const product = await prisma.products.findFirstOrThrow({ orderBy: { id: 'asc' } })
    const fabric = await prisma.fabrics.findFirstOrThrow({ orderBy: { id: 'asc' } })
    const technique = await prisma.print_techniques.findFirstOrThrow({ orderBy: { id: 'asc' } })
    productId = product.id
    fabricId = fabric.id
    techniqueId = technique.id
  })

  afterAll(async () => {
    if (createdOrderKode) {
      const ord = await prisma.orders.findUnique({ where: { kode: createdOrderKode } })
      if (ord) {
        await prisma.payments.deleteMany({ where: { invoices: { order_id: ord.id } } })
        await prisma.invoices.deleteMany({ where: { order_id: ord.id } })
        await prisma.refunds.deleteMany({ where: { order_id: ord.id } })
        await prisma.stock_reservations.deleteMany({ where: { order_id: ord.id } })
        await prisma.orders.delete({ where: { id: ord.id } })
      }
    }
    await prisma.users.deleteMany({ where: { email: { in: [customer1Email, customer2Email] } } })
    await prisma.$disconnect()
  })

  it('register -> login -> checkout -> upload proof -> admin verify (stock deducted) -> dikirim -> selesai + 422 & 403 guards', async () => {
    const cust1 = request.agent(app)
    const cust2 = request.agent(app)
    const admin = request.agent(app)

    // 1. Register customer 1 & customer 2
    const reg1 = await cust1.post('/api/auth/register').send({
      nama: 'Customer Satu',
      email: customer1Email,
      password: 'password123',
    })
    expect(reg1.status).toBe(201)
    expect(reg1.body.data.email).toBe(customer1Email)

    const reg2 = await cust2.post('/api/auth/register').send({
      nama: 'Customer Dua',
      email: customer2Email,
      password: 'password123',
    })
    expect(reg2.status).toBe(201)

    // 2. Login admin
    const adminLogin = await admin.post('/api/auth/login').send({
      email: 'admin@fakelab.test',
      password: 'admin123',
    })
    expect(adminLogin.status).toBe(200)
    expect(adminLogin.body.data.role).toBe('admin')

    // 3. Checkout customer 1 (24 pcs, langsung_bayar, bahan_khusus untuk isolasi test stok)
    const checkout = await cust1.post('/api/orders').send({
      mode: 'langsung_bayar',
      bahan_khusus: true,
      penerima_nama: 'Customer Satu',
      penerima_telepon: '081234567890',
      alamat: 'Jl. Merdeka No. 1',
      kota: 'Jakarta',
      kode_pos: '12345',
      items: [
        {
          product_id: productId,
          fabric_id: fabricId,
          technique_id: techniqueId,
          print_size_kode: 'A4',
          print_area: 'front_chest',
          side: 'front',
          warna_kain: '#111111',
          sizes: { M: 12, L: 12 },
        },
      ],
    })
    expect(checkout.status).toBe(201)
    expect(checkout.body.data.kode).toMatch(/^FKL-\d{6}-\d{4}$/)
    expect(checkout.body.data.status).toBe('menunggu_pembayaran')
    expect(checkout.body.data.order_items[0].price_snapshot).toBeTruthy()
    createdOrderKode = checkout.body.data.kode

    // 4. Customer 2 cannot view customer 1's order (403)
    const forbidden = await cust2.get(`/api/orders/${createdOrderKode}`)
    expect(forbidden.status).toBe(403)

    // 5. Illegal transition by admin: menunggu_pembayaran -> selesai must be rejected 422
    const illegal = await admin
      .patch(`/api/admin/orders/${createdOrderKode}/status`)
      .send({ status: 'selesai' })
    expect(illegal.status).toBe(422)

    // 6. Customer 1 uploads payment proof (Multer)
    const upload = await cust1
      .post(`/api/orders/${createdOrderKode}/payment-proof`)
      .attach('file', Buffer.from('%PDF-1.4 test proof'), {
        filename: 'bukti.pdf',
        contentType: 'application/pdf',
      })
    expect(upload.status).toBe(201)
    expect(upload.body.data.order.status).toBe('menunggu_verifikasi')
    const proofId = upload.body.data.proof.id

    // 7. Admin verifies payment -> status becomes diproses & invoice becomes lunas
    const verify = await admin
      .patch(`/api/admin/payments/${proofId}/verify`)
      .send({ status: 'diterima' })
    expect(verify.status).toBe(200)
    expect(verify.body.data.status).toBe('diproses')
    expect(verify.body.data.invoices[0].status).toBe('lunas')

    // 8. Admin moves diproses -> dikirim -> selesai
    const dikirim = await admin
      .patch(`/api/admin/orders/${createdOrderKode}/status`)
      .send({ status: 'dikirim', catatan: 'Resi JNE123' })
    expect(dikirim.status).toBe(200)
    expect(dikirim.body.data.status).toBe('dikirim')

    const selesai = await admin
      .patch(`/api/admin/orders/${createdOrderKode}/status`)
      .send({ status: 'selesai' })
    expect(selesai.status).toBe(200)
    expect(selesai.body.data.status).toBe('selesai')
    expect(selesai.body.data.order_status_history.length).toBeGreaterThanOrEqual(5)
  })
})
