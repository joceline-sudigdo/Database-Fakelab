import { PrismaClient } from '@prisma/client'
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
} from '../src/mock/data'
import { seedExpenses, seedOrders } from '../src/mock/seed'

const prisma = new PrismaClient()

async function main() {
  for (const u of mockUsers) {
    const passwordHash = await bcrypt.hash(u.password, 10)
    await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        id: u.id,
        nama: u.nama,
        email: u.email,
        passwordHash,
        role: u.role,
        aktif: u.aktif,
      },
    })
  }

  for (const p of mockProducts) {
    await prisma.product.upsert({
      where: { id: p.id },
      update: {},
      create: p,
    })
  }

  for (const f of mockFabrics) {
    await prisma.fabric.upsert({
      where: { id: f.id },
      update: {},
      create: {
        id: f.id,
        nama: f.nama,
        tambahan: f.tambahan,
        deskripsi: f.deskripsi,
        kategoriJson: f.kategori ? JSON.stringify(f.kategori) : null,
      },
    })
  }

  for (const t of mockTechniques) {
    await prisma.printTechnique.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        nama: t.nama,
        tambahan: t.tambahan,
        deskripsi: t.deskripsi,
        kategoriJson: t.kategori ? JSON.stringify(t.kategori) : null,
      },
    })
  }

  for (const ps of mockPrintSizes) {
    await prisma.printSizeOption.upsert({
      where: { id: ps.id },
      update: {},
      create: ps,
    })
  }

  for (const tier of mockDiscountTiers) {
    await prisma.discountTier.upsert({
      where: { minQty: tier.minQty },
      update: {},
      create: {
        minQty: tier.minQty,
        persen: tier.persen,
        catatan: tier.catatan ?? null,
      },
    })
  }

  await prisma.storeSetting.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      biayaFilm: mockSettings.biayaFilm,
      gratisFilmMinQty: mockSettings.gratisFilmMinQty,
      minimalOrder: mockSettings.minimalOrder,
    },
  })

  for (const pf of mockPortfolio) {
    await prisma.portfolioItem.upsert({
      where: { id: pf.id },
      update: {},
      create: {
        id: pf.id,
        judul: pf.judul,
        teknik: pf.teknik,
        bahan: pf.bahan,
        jumlah: pf.jumlah,
        kategori: pf.kategori,
        warna: pf.warna,
        gambar: pf.gambar ?? null,
      },
    })
  }

  const existingOrders = await prisma.order.count()
  if (existingOrders === 0) {
    for (const o of seedOrders()) {
      await prisma.order.create({
        data: {
          kode: o.kode,
          userId: o.userId,
          customerNama: o.customerNama,
          tanggal: new Date(o.tanggal),
          mode: o.mode,
          status: o.status,
          alamatNama: o.alamat.nama,
          alamatTelepon: o.alamat.telepon,
          alamatJalan: o.alamat.alamat,
          alamatKota: o.alamat.kota,
          alamatKodePos: o.alamat.kodePos,
          catatan: o.catatan,
          estimasiTotal: Math.round(o.estimasiTotal),
          hargaFinal: o.hargaFinal,
          catatanNego: o.catatanNego,
          diverifikasiPada: o.diverifikasiPada ? new Date(o.diverifikasiPada) : null,
          items: {
            create: o.items.map((item) => ({
              id: `${o.kode}-${item.id}`,
              configJson: JSON.stringify(item.config),
              estimateJson: JSON.stringify(item.estimate),
            })),
          },
          riwayat: {
            create: o.riwayat.map((r) => ({
              status: r.status,
              waktu: new Date(r.waktu),
              catatan: r.catatan ?? null,
            })),
          },
          ...(o.bukti
            ? {
                bukti: {
                  create: {
                    fileName: o.bukti.fileName,
                    mime: o.bukti.mime,
                    uploadedAt: new Date(o.bukti.uploadedAt),
                    dataUrl: o.bukti.dataUrl ?? null,
                    status: o.bukti.status,
                    alasan: o.bukti.alasan ?? null,
                  },
                },
              }
            : {}),
        },
      })
    }
  }

  for (const exp of seedExpenses()) {
    await prisma.expense.upsert({
      where: { id: exp.id },
      update: {},
      create: exp,
    })
  }

  console.log('Seed completed successfully.')
}

main()
  .catch((e) => {
    console.error('Seed error:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
