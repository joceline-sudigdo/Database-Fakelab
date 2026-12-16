import 'dotenv/config'
import { PrismaClient, user_role } from '@prisma/client'
import bcrypt from 'bcryptjs'
import {
  mockDiscountTiers,
  mockFabrics,
  mockPortfolio,
  mockPrintSizes,
  mockProducts,
  mockSettings,
  mockTechniques,
  mockUsers,
} from '../../src/mock/data'

const prisma = new PrismaClient()

async function main() {
  // 1. Ensure product_categories map
  const cats = await prisma.product_categories.findMany()
  const catByCode = new Map(cats.map((c) => [c.kode, c.id]))

  // 2. Users (3 akun uji)
  for (const u of mockUsers) {
    const password_hash = await bcrypt.hash(u.password, 10)
    await prisma.users.upsert({
      where: { email: u.email },
      update: {},
      create: {
        nama: u.nama,
        email: u.email,
        password_hash,
        role: u.role as user_role,
        aktif: u.aktif,
      },
    })
  }

  // 3. Products
  const existingProducts = await prisma.products.count()
  if (existingProducts === 0) {
    for (const p of mockProducts) {
      const category_id = catByCode.get(p.kategori)
      if (!category_id) continue
      await prisma.products.create({
        data: {
          category_id,
          nama: p.nama,
          deskripsi: p.deskripsi,
          harga_dasar: p.hargaDasar,
          minimal_order: p.minimalOrder,
          estimasi_produksi_hari: p.estimasiProduksiHari,
          gambar_url: p.gambar,
          model_url: p.modelUrl,
          stok: p.stok,
          stok_minimum: p.stokMinimum,
          aktif: true,
        },
      })
    }
  }

  // 4. Fabrics + fabric_categories (M:N)
  const fabricByName = new Map<string, number>()
  for (const f of mockFabrics) {
    const row = await prisma.fabrics.upsert({
      where: { nama: f.nama },
      update: {},
      create: {
        nama: f.nama,
        tambahan: f.tambahan,
        deskripsi: f.deskripsi,
        aktif: true,
      },
    })
    fabricByName.set(f.nama, row.id)

    if (f.kategori?.length) {
      for (const kode of f.kategori) {
        const category_id = catByCode.get(kode)
        if (!category_id) continue
        await prisma.fabric_categories.upsert({
          where: { fabric_id_category_id: { fabric_id: row.id, category_id } },
          update: {},
          create: { fabric_id: row.id, category_id },
        })
      }
    }
  }

  // 5. Print techniques + technique_categories (M:N)
  const techByName = new Map<string, number>()
  for (const t of mockTechniques) {
    const row = await prisma.print_techniques.upsert({
      where: { nama: t.nama },
      update: {},
      create: {
        nama: t.nama,
        tambahan: t.tambahan,
        deskripsi: t.deskripsi,
        aktif: true,
      },
    })
    techByName.set(t.nama, row.id)

    if (t.kategori?.length) {
      for (const kode of t.kategori) {
        const category_id = catByCode.get(kode)
        if (!category_id) continue
        await prisma.technique_categories.upsert({
          where: { technique_id_category_id: { technique_id: row.id, category_id } },
          update: {},
          create: { technique_id: row.id, category_id },
        })
      }
    }
  }

  // 6. Print sizes
  for (const ps of mockPrintSizes) {
    await prisma.print_sizes.upsert({
      where: { kode: ps.id },
      update: {},
      create: {
        kode: ps.id,
        label: ps.label,
        dimensi: ps.cm,
        tambahan: ps.tambahan,
      },
    })
  }

  // 7. Discount tiers
  for (const tier of mockDiscountTiers) {
    await prisma.discount_tiers.upsert({
      where: { min_qty: tier.minQty },
      update: {},
      create: {
        min_qty: tier.minQty,
        persen: tier.persen,
        catatan: tier.catatan ?? null,
      },
    })
  }

  // 8. Store settings
  const settingPairs: [string, string][] = [
    ['biaya_film', String(mockSettings.biayaFilm)],
    ['gratis_film_min_qty', String(mockSettings.gratisFilmMinQty)],
    ['minimal_order', String(mockSettings.minimalOrder)],
  ]
  for (const [key, value] of settingPairs) {
    await prisma.store_settings.upsert({
      where: { key },
      update: {},
      create: { key, value },
    })
  }

  // 9. Portfolio items
  const existingPortfolio = await prisma.portfolio_items.count()
  if (existingPortfolio === 0) {
    for (const pf of mockPortfolio) {
      const category_id = catByCode.get(pf.kategori)
      if (!category_id) continue
      await prisma.portfolio_items.create({
        data: {
          judul: pf.judul,
          category_id,
          technique_id: techByName.get(pf.teknik) ?? null,
          fabric_id: fabricByName.get(pf.bahan) ?? null,
          jumlah: pf.jumlah,
          warna: pf.warna,
          gambar_url: pf.gambar ?? null,
        },
      })
    }
  }

  // 10. Sample expenses
  const existingExpenses = await prisma.expenses.count()
  if (existingExpenses === 0) {
    const owner = await prisma.users.findUnique({ where: { email: 'owner@fakelab.test' } })
    const sampleExpenses = [
      { tanggal: new Date('2026-08-05'), deskripsi: 'Tinta plastisol', jumlah: 1800000 },
      { tanggal: new Date('2026-09-02'), deskripsi: 'Screen dan emulsi', jumlah: 950000 },
      { tanggal: new Date('2026-09-28'), deskripsi: 'Listrik workshop', jumlah: 700000 },
      { tanggal: new Date('2026-10-10'), deskripsi: 'Bahan Heavy Fleece', jumlah: 2400000 },
      { tanggal: new Date('2026-11-03'), deskripsi: 'Gaji operator', jumlah: 3000000 },
    ]
    for (const e of sampleExpenses) {
      await prisma.expenses.create({
        data: { ...e, created_by: owner?.id ?? null },
      })
    }
  }

  console.log('Seed PostgreSQL FAKELAB selesai.')
}

main()
  .catch((err) => {
    console.error('Seed error:', err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
