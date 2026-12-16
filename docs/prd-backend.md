# PRD Backend — FAKELAB (server Express + PostgreSQL/Supabase)

| | |
|---|---|
| Versi | 1.0 — 16 Desember 2026 (turunan PRD utama v2.2) |
| Penanggung jawab | Anggota B (Backend) |
| Deadline | Feature freeze + deploy **Jumat 18 Des 2026**, pengumpulan **Minggu 20 Des 2026** |
| Dokumen induk | PRD utama di Google Doc "Fakelab" (tab 01 PRD), tab 02 Pembagian Tugas (B1–B12) |

## 0. Cara memakai dokumen ini (untuk manusia dan asisten AI)

- Dokumen ini adalah **spesifikasi lengkap untuk membangun folder `server/`**. Baca seluruhnya sebelum menulis kode.
- Urutan sumber kebenaran jika ada perbedaan:
  1. [`database/schema.sql`](../database/schema.sql) — nama tabel, kolom, enum, fungsi, dan kode error. **Jangan diubah oleh backend**; perubahan skema lewat Anggota C.
  2. Dokumen ini.
  3. PRD utama di Google Doc.
  4. Kode frontend `src/` (prototipe mock) — dipakai untuk bentuk data yang diharapkan FE, bukan untuk aturan bisnis.
- Prinsip utama proyek: **aturan uang dan stok dijaga database** (constraint, trigger, fungsi PL/pgSQL). Backend **tidak menulis ulang** logika itu di TypeScript. Backend bertugas: autentikasi, otorisasi peran, validasi input, memanggil fungsi/trigger database dalam transaksi, memetakan error, mengelola file, dan menyajikan JSON ke FE.
- Jika sebuah aturan tidak ada di dokumen ini, cek `schema.sql` dulu; jangan menebak.

## 1. Kondisi saat ini

| Bagian | Status |
|---|---|
| Database | **Sudah jalan di Supabase** (region Singapore). `schema.sql` + `supabase_setup.sql` sudah dijalankan; `test_supabase.sql` sudah dijalankan dan semua barisnya harus LULUS (tabel, fungsi, view, zona waktu WIB, job pg_cron `expire-invoices`, akses anon ditutup, alur pesanan–bayar–stok). |
| Backend `server/` | **Belum ada.** Semua di dokumen ini. |
| Frontend | Next.js 14 di root repo. Semua data masih mock localStorage lewat `src/services/*.service.ts` (`mockRequest`). Setelah API siap, Anggota A mengganti isi service menjadi `fetch`. |
| Storage | Bucket Supabase **belum dibuat** (tugas backend, lihat §10). |

Isi database yang sudah ada: 29 tabel, 14 enum, 33 fungsi, 10 trigger, 9 view. Data awal: 9 kategori produk, 4 ukuran cetak (A3/A4/A5/LOGO), 3 tier diskon, `store_settings`, 2 kanal pembayaran contoh (BCA, DANA; QRIS asli diisi owner, tidak di-seed), 7 bahan non-dasar + paket kemasan. **Produk, kain, teknik, akun, dan bahan dasar belum ada** → diisi seed backend (§11).

## 2. Ruang lingkup backend

**Dikerjakan backend:** setup server, seed, auth + peran, katalog & master data (CRUD), mesin harga, pesanan (checkout, status, harga final), API pembayaran (tagihan, termin, QRIS dinamis, unggah bukti, verifikasi, tolak, perpanjang, refund, kanal, pengaturan), API stok (bahan, resep, pembelian, penyesuaian, mutasi, kebutuhan), laporan owner, pemeta error, Swagger, API test, README, deploy ke Vercel.

**Bukan tugas backend:**
- Menulis/mengubah fungsi, trigger, view, constraint SQL (Anggota C).
- Menjalankan penjadwal kedaluwarsa di production — sudah dijalankan **pg_cron** di database. Backend **tidak boleh** memasang node-cron di Vercel.
- UI (Anggota A dan D). Render gambar QR dilakukan FE dari teks QRIS.

## 3. Teknologi dan struktur

| Item | Pilihan |
|---|---|
| Runtime | Node.js 20, TypeScript (strict) |
| Framework | Express 4 |
| DB access | Prisma (hasil `prisma db pull`) untuk CRUD tabel biasa; **`$queryRaw` / `$executeRaw` berparameter** untuk fungsi dan view |
| Validasi | Zod (body, query, params) |
| Auth | bcrypt (cost 10), jsonwebtoken, cookie httpOnly |
| File | `@supabase/supabase-js` (Storage) |
| Dokumentasi | Swagger UI di `/api/docs` (swagger-jsdoc atau zod-to-openapi) |
| Test | Vitest + Supertest |
| Deploy | Vercel Function (project terpisah, root `server/`) |

Struktur yang disarankan:

```
server/
  package.json            # scripts: dev, build, start, test, db:pull, db:seed
  tsconfig.json
  vercel.json             # rewrite semua path ke api/index.ts
  .env.example            # hanya nama variabel, tanpa nilai rahasia
  prisma/schema.prisma    # hasil prisma db pull, jangan diedit manual selain generator/datasource
  api/index.ts            # export default app (entry Vercel)
  src/
    app.ts                # express(), middleware, router
    server.ts             # app.listen untuk lokal
    config/env.ts         # baca + validasi env dengan Zod
    db/prisma.ts          # PrismaClient singleton
    db/tx.ts              # helper withActor (lihat §5)
    middleware/           # auth.ts, role.ts, validate.ts, error.ts
    lib/errors.ts         # pemeta error PostgreSQL → HTTP (lihat §6)
    lib/storage.ts        # signed upload URL, signed read URL
    lib/pricing.ts        # mesin harga (lihat §8)
    modules/
      auth/  catalog/  pricing/  orders/  payments/  stock/  owner/  admin-master/
        *.routes.ts  *.service.ts  *.schema.ts (Zod)
  seed/seed.ts
  tests/*.test.ts
```

## 4. Variabel lingkungan

| Nama | Dipakai | Keterangan |
|---|---|---|
| `DATABASE_URL` | runtime | Supabase **Transaction pooler**, port **6543**, tambahkan `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | `prisma db pull`, seed | Supabase **Direct connection**, port **5432** |
| `JWT_SECRET` | auth | string acak ≥ 32 karakter |
| `SUPABASE_URL` | storage | URL project |
| `SUPABASE_SERVICE_ROLE_KEY` | storage | **hanya di backend**, jangan pernah dikirim ke FE |
| `FRONTEND_URL` | CORS | contoh `http://localhost:3000` |
| `PORT` | lokal | default 4000 |

Nilai asli hanya di `server/.env` (lokal) dan dashboard Vercel. **`.env` tidak boleh di-commit**; buat `server/.env.example` berisi nama variabel saja. Pastikan `.gitignore` root mencakup `server/.env`.

`prisma/schema.prisma`:

```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

## 5. Aturan wajib akses database

1. **Semua aksi yang mengubah data dijalankan dalam satu transaksi interaktif** dan diawali pengisian pelaku:
   ```ts
   // db/tx.ts
   export async function withActor<T>(userId: number | null, note: string | null,
                                      fn: (tx: Prisma.TransactionClient) => Promise<T>) {
     return withDeadlockRetry(() => prisma.$transaction(async (tx) => {
       await tx.$executeRaw`SELECT set_config('app.user_id', ${String(userId ?? '')}, true)`
       await tx.$executeRaw`SELECT set_config('app.status_note', ${note ?? ''}, true)`
       return fn(tx)
     }))
   }
   ```
   - `set_config(..., true)` = `SET LOCAL` (hanya berlaku di transaksi ini). **Dilarang `SET` tanpa LOCAL**: koneksi pooler dipakai bergantian, pelaku bisa tertukar antar pengguna.
   - `app.user_id` dibaca `fn_actor()` untuk kolom `changed_by`, `diproses_oleh`, `oleh`. `app.status_note` masuk ke `order_status_history.catatan`.
2. **Status pesanan diubah dengan `UPDATE orders SET status = ...` saja.** Trigger yang mengurus sisanya: validasi transisi, syarat lunas, riwayat status, pembuatan tagihan, pembatalan tagihan/bukti, reservasi/pemakaian/pelepasan stok. Jangan menyalin logika ini ke TypeScript.
3. **Stok tidak pernah di-UPDATE langsung.** `materials.on_hand` dan `reserved` hanya berubah lewat: trigger status pesanan, `INSERT material_purchase_items` (pembelian), atau `SELECT fn_adjust_stock(...)`. Saat CRUD bahan, kolom `on_hand`/`reserved` **tidak boleh** ada di body.
4. **`stock_movements` read-only** (trigger menolak UPDATE/DELETE).
5. **Uang = integer rupiah**. Kolom `NUMERIC` (stok) dikirim ke FE sebagai `number` (`Number(x)`); `BIGINT` dari view → `Number()` sebelum `res.json` (BigInt tidak bisa di-serialize).
6. **Panggilan fungsi selalu berparameter** (tagged template `$queryRaw\`...${x}\``). Jangan `$queryRawUnsafe` dengan string gabungan.
7. **Retry deadlock**: jika error SQLSTATE `40P01`, ulangi seluruh transaksi 1 kali.
8. Query baca tanpa efek samping (katalog, laporan) boleh tanpa transaksi.
9. Lokal tanpa pg_cron: boleh menjalankan `SELECT fn_expire_invoices()` tiap menit dengan node-cron **hanya** jika `NODE_ENV=development` dan bukan di Vercel. Di Supabase sudah ada job `expire-invoices`.

## 6. Format error dan pemetaan

Fungsi database melempar `RAISE EXCEPTION 'KODE: pesan'` (SQLSTATE `P0001`). Backend mem-parse awalan sebelum `:`.

Format respons error semua endpoint:

```json
{ "error": { "code": "STOK_KURANG", "message": "Kaos Combed 24s Hitam L: butuh 12, tersedia 10, kurang 2", "details": null } }
```

| Kode / kondisi | HTTP |
|---|---|
| `TIDAK_DITEMUKAN`, `TAGIHAN_TIDAK_ADA` | 404 |
| `SUDAH_DIPROSES`, `KODE_UNIK_PENUH`, `STOK_KURANG`, `REFUND_MELEBIHI`, `BATAS_PERPANJANG`, `TAGIHAN_KEDALUWARSA`, `MUTASI_TERKUNCI`, `SIKLUS_BOM` | 409 |
| `TRANSISI_ILEGAL`, `BELUM_LUNAS`, `NOMINAL_TIDAK_SESUAI`, `NOMINAL_TIDAK_VALID`, `CATATAN_WAJIB`, `ALASAN_WAJIB`, `TERMIN_TIDAK_VALID`, `DP_TIDAK_TERSEDIA`, `JAM_TIDAK_VALID`, `QRIS_TIDAK_VALID`, `KANAL_TIDAK_VALID`, `BAHAN_DASAR_BELUM_TERDAFTAR`, `BAHAN_TIDAK_VALID`, `BUKAN_PAKET`, `QTY_TIDAK_VALID` | 422 |
| SQLSTATE `23505` unique violation | 409; jika constraint `uq_payments_waiting` → code `BUKTI_MENUNGGU` ("Masih ada bukti yang sedang dicek"); `users_email_key` → `EMAIL_TERPAKAI` |
| SQLSTATE `23514` check violation | 422, code `DATA_TIDAK_VALID` (sertakan nama constraint di `details`) |
| SQLSTATE `23503` foreign key | 422 `REFERENSI_TIDAK_ADA` untuk input; 409 `MASIH_DIPAKAI` saat delete. Resep memeriksa rujukan lebih dulu: 422 `UKURAN_TIDAK_ADA` / `BAHAN_TIDAK_ADA`, 404 produk/teknik |
| SQLSTATE `40P01` deadlock (setelah retry) | 409 `COBA_LAGI` |
| Zod gagal | 400 `VALIDASI`, `details` = issue Zod |
| Tidak login / token salah | 401 `BELUM_LOGIN` |
| Peran tidak cukup / bukan pemilik data | 403 `DILARANG` |
| Lainnya | 500 `SERVER_ERROR` (jangan bocorkan stack/SQL ke klien) |

Daftar kode lengkap ada di PRD utama §9.1 dan di `schema.sql`. FE memetakan `code` ke pesan ramah.

## 7. Autentikasi dan otorisasi

- `POST /api/auth/register` {nama, email, telepon?, password ≥ 8} → role selalu `customer`. Simpan `bcrypt.hash`.
- `POST /api/auth/login` {email, password} → cek `aktif = true`. Set cookie `fakelab_token` (JWT `{sub: userId, role}`, kedaluwarsa 7 hari): `httpOnly`, `sameSite: 'lax'`, `secure` di production, `path: '/'`.
- `POST /api/auth/logout` → hapus cookie. `GET /api/auth/me` → `{id, nama, email, role, aktif}`.
- Middleware `requireAuth`, `requireRole('admin','owner')`, `requireRole('owner')`.
- Owner otomatis lolos semua cek admin.
- Customer hanya boleh mengakses pesanan, tagihan, dan bukti miliknya (`orders.user_id = req.user.id`), selain itu **403** (bukan 404, agar teruji di API test).
- Saat role/aktif user berubah, cek ulang dari DB di `requireAuth` (satu query `SELECT role, aktif FROM users WHERE id=$1`) agar admin yang dinonaktifkan langsung tertolak.
- Cookie harus first-party: di production FE memakai rewrite `/api/:path*` → backend (§12), jadi FE memanggil `/api/...` relatif. CORS hanya perlu untuk lokal (`origin: FRONTEND_URL, credentials: true`).

## 8. Mesin harga

Port persis dari [`src/utils/pricing.ts`](../src/utils/pricing.ts), sumber data dari DB:

```
unit_price      = products.harga_dasar + fabrics.tambahan + print_techniques.tambahan + print_sizes.tambahan
quantity        = Σ qty per ukuran
gross_subtotal  = unit_price × quantity
tier            = discount_tiers dengan min_qty terbesar yang ≤ quantity
vendor_pabrik   = tier ada dan tier.persen IS NULL
discount_percent= tier.persen ?? 0
film_fee        = quantity ≥ setting gratis_film_min_qty ? 0 : setting biaya_film
subtotal        = round(gross_subtotal × (1 − discount_percent/100) + film_fee)
below_minimum   = quantity < max(setting minimal_order, products.minimal_order)
```

- `POST /api/pricing/quote` (publik) menerima konfigurasi item, mengembalikan objek di atas (camelCase, sama dengan tipe `PriceEstimate` di `src/types/index.ts`).
- Validasi: produk/kain/teknik aktif; kain dan teknik harus terdaftar untuk kategori produk (`fabric_categories`, `technique_categories`); ukuran cetak ada.
- Unit test ≥ 8 kasus: qty 1, qty di bawah MOQ, qty 12/50/100 (tier), film berbayar vs gratis (23 vs 24), vendor pabrik, harga katalog berubah setelah checkout (snapshot tidak ikut berubah).

## 9. Kontrak API

Semua path diawali `/api`. Body/response JSON **camelCase** (map dari kolom snake_case). ID dikirim sebagai number. Tanggal ISO 8601. Kolom "DB" menjelaskan apa yang dipanggil.

### 9.1 Publik dan auth

| Method | Path | Peran | DB / catatan |
|---|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | publik | §7 |
| GET | `/auth/me` | login | |
| GET | `/products?kategori=` | publik | produk `aktif` + kategori |
| GET | `/products/:id` | publik | + daftar kain & teknik yang valid untuk kategorinya |
| GET | `/lookups` | publik | kategori, kain, teknik, ukuran cetak, tier, setting harga (`biaya_film`, `gratis_film_min_qty`, `minimal_order`) dalam satu respons (dipakai `lookupCache.ts` FE) |
| GET | `/portfolio` | publik | |
| POST | `/pricing/quote` | publik | §8 |

### 9.2 Pesanan (customer)

| Method | Path | DB / catatan |
|---|---|---|
| POST | `/orders` | **Checkout**, lihat alur di bawah |
| GET | `/orders/mine` | pesanan milik user + `v_order_payment` (status bayar, sisa) |
| GET | `/orders/:kode` | detail: item + ukuran, riwayat status (`order_status_history`), tagihan terbuka, ringkasan bayar |

**Alur checkout** (`POST /orders`, satu transaksi `withActor(user.id, null, ...)`):
1. Body: `{ mode: 'langsung_bayar'|'mau_nawar', items: [{productId, fabricId, techniqueId, printSize, printArea, side, warnaKain, artworkUrl?, artworkTransform, sizes: {M: 12, L: 12}}], alamat: {nama, telepon, alamat, kota, kodePos}, catatan }`. Harga dari FE **diabaikan**.
2. Hitung ulang harga tiap item (§8). Tolak 422 jika ada `belowMinimum`. Jika `mode = 'langsung_bayar'` dan ada item `vendorPabrik` → 422 (harus Mau Nawar).
3. Kode pesanan `FKL-YYMMDD-XXXX` (4 karakter acak A–Z0–9; ulangi jika bentrok `orders_kode_key`).
4. `INSERT orders` dengan `status = 'menunggu_pembayaran'` (Langsung Bayar, `harga_final = estimasi_total`) atau `'pending'` (Mau Nawar, `harga_final = NULL`).
   - **Penting:** trigger `orders_payment` membuat tagihan **saat INSERT berstatus menunggu_pembayaran**. Karena itu `INSERT order_items` + `order_item_sizes` harus dilakukan di transaksi yang sama (nominal tagihan diambil dari `estimasi_total`/`harga_final`, bukan dari item, jadi urutan insert aman).
5. `INSERT order_items` (`unit_price`, `quantity`, `discount_percent`, `film_fee`, `subtotal`, `price_snapshot` = JSON lengkap hasil quote + nama produk/kain/teknik saat itu) dan `order_item_sizes`.
6. Cek bahan: `SELECT * FROM fn_check_availability(order_id) WHERE kurang > 0` dan `SELECT * FROM fn_missing_base(order_id)`.
   - `fn_setting('mode_cek_stok') = 'tolak'` dan ada kekurangan → lempar 409 `STOK_KURANG` (transaksi rollback).
   - Mode `peringatan` (default) → simpan tetap, kembalikan `peringatanBahan: [...]` di respons.
7. Respons 201: pesanan + tagihan (jika ada).

> **Status (16 Des):** endpoint §9.3, pembayaran/tagihan di §9.4, refund/kanal/pengaturan/laporan kas di §9.5, panel bahan §9.4, seluruh §9.6, dan `/owner/reports/inventory` **sudah dibuat role C** di `server/src/routes/payment.routes.ts` dan `server/src/routes/stock.routes.ts` (helper `server/src/lib/db.ts`, `server/src/lib/storage.ts`), dipasang di `app.ts` sebelum router lama. Semuanya memakai `$queryRaw` ke fungsi/view DB, jadi tidak bergantung pada model Prisma. Endpoint lama yang tertimpa (`PATCH /admin/payments/:id/verify`, `GET/POST /admin/stock`, `POST /orders/:kode/payment-proof`) boleh dihapus BE. Sisa untuk BE: auth, katalog, checkout (§9.2), status pesanan, harga final, master data.

### 9.3 Tagihan dan pembayaran (customer)

| Method | Path | DB / catatan |
|---|---|---|
| GET | `/payment-accounts` | kanal `aktif` urut `urutan`; **jangan kirim `qris_payload`** ke customer, cukup `punyaQrisDinamis: boolean` |
| GET | `/orders/:kode/invoice` | tagihan terbuka (`no, tahap, nominalDasar, kodeUnik, nominalTagihan, jatuhTempo, diperpanjang`), semua tagihan + pembayaran (riwayat, termasuk ditolak), `v_order_payment`, dan `opsiDp: boolean` (= total ≥ `minimal_dp` dan tagihan terbuka bertahap penuh/dp) |
| PATCH | `/orders/:kode/invoice/term` | `{termin: 'penuh'|'dp'}` → `SELECT * FROM fn_change_term(order_id, termin::invoice_stage)` |
| GET | `/orders/:kode/invoice/qris?account_id=` | `SELECT fn_invoice_qris(invoice_id, account_id) AS payload` → `{payload: string | null, gambarUrl}`. `null` = kanal hanya punya gambar statis |
| POST | `/orders/:kode/payments/upload-url` | `{fileName, mime, size}` → validasi mime (`image/jpeg`, `image/png`, `application/pdf`) dan size ≤ 5 MB → signed upload URL (§10) `{path, signedUrl, token}` |
| POST | `/orders/:kode/payments` | `{accountId, path, fileName, mime}` → cek file ada di Storage dan `path` berawalan folder milik pesanan ini → `INSERT payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)` untuk tagihan terbuka. Trigger mengubah pesanan ke `menunggu_verifikasi` |
| GET | `/payments/:id/proof` | pemilik pesanan / admin / owner → `{url}` signed read URL 5 menit |

Catatan pemetaan ke FE prototipe (`src/types/index.ts`): FE lama memakai `termin: 'lunas'|'dp'` dan `tahap: 'lunas'|'dp'|'pelunasan'`, sedangkan DB memakai **`penuh`**. API memakai nilai DB (`penuh`); beri tahu Anggota A agar menyesuaikan tipe FE. `nominalTagihan` dari DB = nominal yang harus ditransfer (FE lama menyebutnya `nominal`).

### 9.4 Admin: pesanan dan pembayaran

| Method | Path | Peran | DB / catatan |
|---|---|---|---|
| GET | `/admin/orders?status=&q=&from=&to=` | admin | daftar + `v_order_payment` |
| GET | `/admin/orders/:kode` | admin | detail lengkap + tagihan + pembayaran + panel bahan |
| PATCH | `/admin/orders/:kode/status` | admin | `{status, catatan?}` → `withActor(admin, catatan)` + `UPDATE orders SET status`. Error trigger (`TRANSISI_ILEGAL`, `BELUM_LUNAS`, `STOK_KURANG`, `BAHAN_DASAR_BELUM_TERDAFTAR`) diteruskan sesuai §6. Status `diproses` **tidak** di-set manual: terjadi otomatis saat verifikasi |
| PATCH | `/admin/orders/:kode/final-price` | admin | Mau Nawar: `{hargaFinal, catatanNego, lanjutBayar: boolean}` → `UPDATE orders SET harga_final, catatan_nego` lalu jika `lanjutBayar` ubah status ke `menunggu_pembayaran` (trigger membuat tagihan). Kembalikan hasil `fn_check_availability` |
| PATCH | `/admin/orders/:kode/special-material` | admin | `{bahanKhusus: boolean}` → `orders.bahan_khusus` (dilewati modul stok). Hanya sebelum `diproses` |
| GET | `/admin/orders/:kode/materials` | admin | `fn_order_requirements` + `fn_check_availability` + `fn_missing_base` + `stock_reservations` + `v_order_material_cost` |
| GET | `/admin/payments?status=&from=&to=&accountId=` | admin | riwayat semua pembayaran |
| GET | `/admin/payments/queue` | admin | `SELECT * FROM v_payment_queue ORDER BY diajukan_pada` |
| GET | `/admin/payments/summary` | admin | jumlah antrean, total diterima hari ini, piutang (`v_receivables`) |
| GET | `/admin/payments/export.csv` | admin | CSV dari filter yang sama; header `Content-Disposition: attachment` |
| PATCH | `/admin/payments/:id/verify` | admin | `{nominalDiterima, paksa?, catatan?}` → `SELECT * FROM fn_verify_payment(id, nominal, paksa, catatan)`. Fungsi ini sekaligus melunasi tagihan, memindahkan pesanan ke `diproses` (→ reservasi stok), dan menerbitkan tagihan pelunasan untuk DP |
| PATCH | `/admin/payments/:id/reject` | admin | `{alasan}` → `SELECT fn_reject_payment(id, alasan)` |
| PATCH | `/admin/invoices/:no/extend` | admin | `{jam: 6|24|48}` → `SELECT * FROM fn_extend_invoice(no, jam)` |

### 9.5 Owner: uang, laporan, akun

| Method | Path | DB / catatan |
|---|---|---|
| GET | `/owner/refunds`, `/owner/refunds/candidates` | refund tercatat; kandidat = `v_order_payment` dengan status pesanan `dibatalkan` dan `total_diterima > total_refund` |
| POST | `/owner/refunds` | `{orderKode, jumlah, alasan, tujuan}` → `INSERT refunds` (trigger `refunds_limit` → `REFUND_MELEBIHI`) |
| GET/POST/PATCH/DELETE | `/owner/payment-accounts[/:id]` | CRUD kanal. `qrisPayload` divalidasi dengan `SELECT fn_qris_dynamic($1, 10000)` sebelum simpan (lempar `QRIS_TIDAK_VALID`). Hapus kanal yang sudah dipakai `payments` → tolak 409, sarankan nonaktifkan. Minimal satu kanal aktif. Gambar QR statis diunggah ke bucket `payment-qris` |
| GET | `/owner/payment-accounts/:id/qris-preview` | `fn_qris_dynamic(payload, 10000)` untuk pratinjau Rp10.000 |
| GET/PUT | `/owner/payment-settings` | `store_settings` key: `batas_bayar_jam`, `dp_persen`, `minimal_dp`, `pelunasan_hari`, `maks_perpanjang` (≤ 3), `mode_cek_stok` (`peringatan`/`tolak`). Validasi angka dengan Zod |
| CRUD | `/owner/expenses` | `expenses` manual (baris dengan `purchase_id` tidak boleh diubah/hapus dari sini) |
| CRUD | `/owner/admins` | users role `admin`; nonaktifkan, bukan hapus |
| GET | `/owner/reports/sales?from&to` | `v_sales_recap` |
| GET | `/owner/reports/cash?from&to` | `v_cash_daily` + total (kas masuk, refund, pengeluaran, laba kotor = masuk − refund − pengeluaran) + `v_receivables` |
| GET | `/owner/reports/inventory` | `v_inventory_value`, pemakaian per bulan (`stock_movements` jenis `pemakaian`), `v_order_material_cost` |

### 9.6 Admin: stok dan resep

| Method | Path | DB / catatan |
|---|---|---|
| GET | `/admin/materials?kelompok=&status=` | `v_material_stock` (+ bahan paket dari `materials`) |
| POST/PATCH | `/admin/materials[/:id]` | kode, nama, kelompok, satuan, product/fabric/warna (**uppercase `#RRGGBB`**)/size untuk `bahan_dasar`, stok_minimum, aktif. **Tanpa on_hand/reserved** |
| DELETE | `/admin/materials/:id` | ditolak 409 jika punya mutasi atau dipakai resep → nonaktifkan |
| GET/PUT | `/admin/materials/:id/components` | komponen paket (`material_components`); trigger menolak `BUKAN_PAKET`, `SIKLUS_BOM`. PUT = ganti seluruh daftar dalam satu transaksi |
| GET/PUT | `/admin/bom/products/:id` | `product_bom` [{materialId, qtyPerPcs}] |
| GET/PUT | `/admin/bom/techniques/:id` | `technique_bom` [{printSizeKode, materialId, qtyPerPcs}] |
| GET | `/admin/stock/movements?materialId=&jenis=&orderKode=&from=&to=` | `stock_movements` + nama bahan, paginasi |
| GET | `/admin/stock/low` | `v_material_stock WHERE status <> 'aman'` |
| GET | `/admin/stock/shortage` | `v_material_shortage` |
| GET/POST | `/admin/purchases` | POST `{pemasok, tanggal?, catatan?, items: [{materialId, qty, hargaSatuan}]}` → satu transaksi: `INSERT material_purchases (dibuat_oleh)` lalu `INSERT material_purchase_items` per item. Trigger menambah stok, harga beli terakhir, dan `expenses` |
| POST | `/admin/stock-adjustments` | `{materialId, delta, alasan}` → jika `abs(delta) > 10% on_hand` dan peran bukan owner → 403. Lalu `SELECT fn_adjust_stock(id, delta, alasan)` |

### 9.7 Admin: master data

CRUD `/admin/products`, `/admin/fabrics` (+ kategori), `/admin/techniques` (+ kategori), `/admin/print-sizes`, `/admin/tiers`, `/admin/settings` (setting harga: `biaya_film`, `gratis_film_min_qty`, `minimal_order`), `/admin/portfolio`. Hapus data yang sudah dipakai pesanan → 409, gunakan `aktif = false`.

## 10. File (Supabase Storage)

| Bucket | Akses | Isi | Path |
|---|---|---|---|
| `payment-proofs` | **privat** | bukti bayar | `orders/{kode}/{uuid}.{ext}` |
| `payment-qris` | publik | gambar QR statis kanal | `accounts/{id}/{uuid}.png` |
| `artworks` (opsional, P1) | privat | artwork customizer | `users/{userId}/{uuid}.{ext}` |

- Buat bucket sekali lewat dashboard Supabase → Storage, atau skrip `seed` memakai service role.
- Upload dari browser langsung ke Storage: backend memanggil `supabase.storage.from('payment-proofs').createSignedUploadUrl(path)`; FE memakai `uploadToSignedUrl(path, token, file)`. Alasan: batas body Vercel Function 4,5 MB, sedangkan bukti boleh 5 MB.
- Saat `POST /orders/:kode/payments`, backend memastikan file ada (`list`/`info`) dan ukuran/mime sesuai sebelum `INSERT payments`. `bukti_url` menyimpan **path** (bukan URL publik).
- Baca bukti: `createSignedUrl(path, 300)` setelah cek hak akses.
- Pengembangan lokal boleh memakai Supabase Storage yang sama (lebih sederhana daripada Multer + disk). Jika memakai disk lokal `uploads/`, folder itu wajib di `.gitignore`.

## 11. Seed

`npm run db:seed` (koneksi `DIRECT_URL`, idempoten dengan `ON CONFLICT DO NOTHING`):
1. **Katalog dan stok sudah diisi oleh [`database/seed_stok.sql`](../database/seed_stok.sql)** (dijalankan role C setelah `schema.sql` + `supabase_setup.sql`): 9 produk, 26 kain, 7 teknik + relasi kategori, 992 bahan dasar (produk × kain × 8 warna palet customizer × ukuran S–3XL atau ALL), resep `product_bom`/`technique_bom`, dan stok awal. **Seed backend jangan menyisipkan ulang produk/kain/teknik/bahan**; cari berdasarkan `nama` (produk, kain, teknik) atau `kode` (bahan) bila butuh id-nya.
2. Akun uji: `customer@fakelab.test`, `admin@fakelab.test`, `owner@fakelab.test`. Password uji diambil dari env `SEED_PASSWORD` (jangan ditulis di repo).
3. Portofolio dari `src/mock/data.ts` (salin datanya ke `server/seed/`; jangan import file FE).
4. Warna kain yang dikirim FE harus salah satu dari 8 swatch `FabricColorSelector.tsx`; warna lain tidak punya bahan dasar → `BAHAN_DASAR_BELUM_TERDAFTAR` (atau set `orders.bahan_khusus = true` untuk pesanan kain khusus).
5. Jangan mengubah 3 kanal contoh; owner menggantinya lewat halaman Pengaturan pembayaran.

Reset DB lokal (`npm run db:reset`): jalankan `database/schema.sql`, `database/seed_stok.sql`, lalu seed backend. **Jangan pernah dijalankan ke Supabase production setelah ada data asli.**

## 12. Deploy (Vercel)

- Project Vercel kedua, **Root Directory `server/`**. `api/index.ts` mengekspor `app`; `vercel.json`:
  ```json
  { "rewrites": [{ "source": "/(.*)", "destination": "/api" }] }
  ```
- Isi env di dashboard Vercel (§4). Build menjalankan `prisma generate`.
- Frontend (project 1) menambah rewrite di `next.config.mjs`: `/api/:path*` → `${BACKEND_URL}/api/:path*`, sehingga cookie tetap di domain FE.
- Tanpa node-cron, tanpa tulis disk. Kedaluwarsa ditangani pg_cron.
- Setelah deploy: buka `/api/docs`, lalu `GET /api/health` (jalankan `SELECT 1`) untuk memastikan koneksi DB.
- Supabase gratis pause setelah ±7 hari tidak dipakai; Vercel cold start 1–3 detik.

## 13. Pengujian

- **Unit (Vitest):** mesin harga ≥ 8 kasus, pemeta error, helper DP/format.
- **API test (Supertest)**, terhadap database uji (PostgreSQL lokal atau project Supabase terpisah, **bukan** production). Skenario wajib:
  1. register → login → checkout Langsung Bayar → tagihan terbit (`INV-YYMM-NNNN`, kode unik 1–499).
  2. ganti termin ke DP → nominal berubah, nomor tetap; QRIS dinamis memuat nominal baru.
  3. upload-url → submit bukti → status `menunggu_verifikasi`; bukti kedua → 409 `BUKTI_MENUNGGU`.
  4. verifikasi nominal salah → 422 `NOMINAL_TIDAK_SESUAI`; dengan `paksa` tanpa catatan → 422 `CATATAN_WAJIB`.
  5. verifikasi saat stok kurang → 409 `STOK_KURANG`, tidak ada perubahan; catat pembelian → verifikasi sukses → `diproses`, reserved naik.
  6. ubah ke `dikirim` sebelum pelunasan → 422 `BELUM_LUNAS`; bayar + verifikasi pelunasan → `dikirim` sukses, on_hand turun.
  7. batal dari `diproses` → reservasi dilepas; refund melebihi → 409 `REFUND_MELEBIHI`.
  8. transisi ilegal → 422; customer lain membuka bukti → 403; admin memanggil endpoint owner → 403.
  9. Mau Nawar: pending → harga final → menunggu_pembayaran → tagihan sesuai harga final.
- Referensi alur yang sudah terbukti di level SQL: [`database/test_supabase.sql`](../database/test_supabase.sql).

## 14. Rencana kerja (sisa waktu)

Hari ini Rabu 16 Des; freeze + deploy Jumat 18 Des. Kerjakan berurutan; P0 dulu.

| Urutan | Tugas (ID Pembagian) | Prioritas | Selesai |
|---|---|---|---|
| 1 | Setup `server/`, env, Prisma `db pull`, error handler, `withActor`, Swagger, `/health` (B1, B8) | P0 | 16 Des |
| 2 | Seed + akun uji + bahan dasar (B2) | P0 | 16 Des |
| 3 | Auth + middleware peran (B3) | P0 | 16 Des |
| 4 | Katalog + `/lookups` + pricing + unit test (B4 baca, B5) | P0 | 17 Des |
| 5 | Checkout + detail pesanan + status admin + harga final (B6) | P0 | 17 Des |
| 6 | Pembayaran: invoice, termin, QRIS, upload, verify, reject, extend, kanal, settings, refund | P0 | 17 Des |
| 7 | Stok: bahan, resep, pembelian, penyesuaian, mutasi, low, shortage, panel bahan | P0 | 18 Des |
| 8 | Laporan owner + pengeluaran + akun admin (B7) | P0 | 18 Des |
| 9 | Deploy Vercel + uji end-to-end di URL publik | P0 | 18 Des |
| 10 | API test Supertest (B10), README (B11) | P0 | 18–19 Des |
| 11 | CRUD master lengkap, portofolio, export CSV, artwork upload | P1 | jika sempat |

Koordinasi: setiap modul selesai → beri tahu Anggota A (FE) path + contoh respons dari Swagger agar service mock bisa diganti.

## 15. Larangan

- Jangan mengubah `database/schema.sql` atau membuat tabel/kolom baru tanpa Anggota C (Prisma `migrate` **tidak dipakai**; skema dikelola SQL).
- Jangan menyimpan harga dari FE; selalu hitung ulang.
- Jangan UPDATE `materials.on_hand/reserved`, `invoices.status`, atau `payments.status` langsung dari aplikasi — pakai fungsi/trigger.
- Jangan `SET` tanpa LOCAL; jangan pakai `$queryRawUnsafe` dengan input pengguna.
- Jangan commit `.env`, service role key, password, file bukti, atau folder `Laporan/`.
- Jangan kirim `qris_payload`, `password_hash`, atau service role key ke customer.
- Jangan pasang node-cron di Vercel.
