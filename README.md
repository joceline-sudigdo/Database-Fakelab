# FAKELAB

Website pemesanan sablon & apparel custom dengan studio mockup 3D dan estimasi harga otomatis.

**Stack:** Next.js 14 (App Router) + TypeScript, Tailwind CSS + komponen gaya shadcn/ui, React Three Fiber + drei (3D),
Zustand, React Hook Form + Zod. Data masih **mock di localStorage**; backend & PostgreSQL menyusul.

## Cara menjalankan

Butuh **Node.js 18.17 atau lebih baru** (disarankan Node 20 LTS) dan npm.

```powershell
cd "D:\joceline\binus\sem 3\Database\FAKELAB-final\FAKELAB"
npm install
Copy-Item .env.example .env      # lalu isi NEXT_PUBLIC_WHATSAPP_NUMBER
npm run dev                      # buka http://localhost:3000
```

Perintah lain:

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan dengan hot reload |
| `npm run build` | Cek TypeScript + build produksi |
| `npm run start` | Menjalankan hasil build (jalankan `build` dulu) |
| `npm run typecheck` | Cek TypeScript saja |

## Akun uji
| Peran | Email | Kata sandi | Halaman awal |
|---|---|---|---|
| Pelanggan | customer@fakelab.test | customer123 | /customer/dashboard |
| Admin | admin@fakelab.test | admin123 | /admin/dashboard |
| Owner | owner@fakelab.test | owner123 | /admin/dashboard (+ menu Owner) |

## Struktur folder
```
src/
  app/                 # routing Next.js (App Router)
    (public)/          # beranda, katalog, customizer, checkout, dll.
    (dashboard)/       # customer/* dan admin/* (menu owner ada di admin/*)
  views/               # isi halaman (client component)
  components/          # ui/ (shadcn), layout/, customizer/ (3D), dashboard/, common/
  services/            # lapisan data — saat ini mock, kelak diganti fetch ke API
  mock/                # "database" localStorage (prefix fakelab-db-v3-)
  stores/              # Zustand: sesi, keranjang, customizer
  utils/               # format, label, harga
```

## Keputusan arah (revisi PRD)
- Alur order: login pelanggan → keranjang → checkout ("Langsung Bayar" atau "Mau Nawar").
- Pembayaran: modul internal pengganti payment gateway (lihat `docs/modul-pembayaran.md`):
  tagihan bernomor dengan kode unik & jatuh tempo (batal otomatis bila lewat), termin bayar penuh atau DP + pelunasan,
  kanal transfer bank / QRIS statis / e-wallet yang dikelola owner, antrean verifikasi dengan pencocokan nominal,
  refund, invoice & kwitansi yang bisa dicetak, dan ekspor CSV transaksi. Menu: Admin → Pembayaran.
- Kategori: Kaos, Polo, Kemeja, Hoodie, Jaket, Celana, Topi, Totebag, Botol/Tumbler.
- Status pesanan (8): Menunggu Konfirmasi, Perlu Klarifikasi, Menunggu Pembayaran, Menunggu Verifikasi,
  Diproses, Dikirim/Siap Diambil, Selesai, Dibatalkan.
- Inventori (stok) tetap ada. Keuangan & laporan owner ada di panel admin, hanya tampil untuk role owner.

## Batasan yang diketahui
- Belum ada backend/database: semua data di localStorage browser. Reset: hapus key `fakelab-*` di localStorage.
- Model GLB belum ada (lihat `public/models/README.md`); viewer memakai bentuk placeholder.
- File artwork & bukti bayar besar tidak tersimpan permanen (batas localStorage).
- Autentikasi, guard rute, dan perhitungan harga hanya simulasi; backend wajib menjadi otoritas.
