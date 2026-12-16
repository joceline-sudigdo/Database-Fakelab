# Modul Pembayaran FAKELAB (pengganti payment gateway)

Mitra belum butuh payment gateway pihak ketiga, jadi FAKELAB punya modul pembayaran internal
yang menjalankan fungsi yang sama: menerbitkan tagihan, menerima pembayaran, mencocokkan dana masuk,
menutup tagihan kedaluwarsa, dan mencatat refund. Semua bisa dijalankan mitra sendiri tanpa biaya MDR.

## Fitur

| Fitur | Setara di payment gateway | Lokasi |
|---|---|---|
| Tagihan bernomor `INV-YYMM-0001` + kode unik 1–499 | Virtual account / nominal unik | Detail pesanan pelanggan |
| Jatuh tempo (default 24 jam), pesanan batal otomatis bila lewat | Expiry time | Otomatis |
| Admin memperpanjang jatuh tempo (+6/24/48 jam) | Extend expiry | Detail pesanan admin |
| Termin bayar penuh atau DP (default 50%, mulai Rp1 juta) + pelunasan | Installment / split payment | Detail pesanan pelanggan |
| Kanal transfer bank, QRIS statis (gambar QR mitra), e-wallet | Payment channels | Admin → Pembayaran → Rekening & aturan (owner) |
| Antrean verifikasi + pencocokan nominal mutasi | Callback / settlement | Admin → Pembayaran |
| Riwayat semua percobaan bayar (termasuk yang ditolak) | Transaction log | Detail pesanan & tab Semua transaksi |
| Refund untuk pesanan batal yang sudah dibayar | Refund API | Detail pesanan admin |
| Invoice & kwitansi siap cetak / PDF | Invoice page | `/customer/orders/[kode]/invoice` |
| Ekspor CSV transaksi | Settlement report | Tab Semua transaksi |
| Laporan keuangan dari kas yang benar-benar masuk (DP, pelunasan, refund) | Dashboard | Owner → Keuangan |

## Aturan bisnis

- Nominal tidak pernah dikirim pelanggan; diambil dari tagihan aktif. Nominal transfer = nominal dasar − kode unik
  (kode unik ditanggung toko, jadi pelanggan tidak membayar lebih).
- Satu pesanan hanya boleh punya satu bukti berstatus *menunggu*.
- Bayar penuh atau DP diterima → pesanan *Diproses*. Pesanan DP tidak bisa diubah ke *Dikirim/Selesai*
  sebelum pelunasan diverifikasi (`lunasPada`).
- Nominal masuk berbeda dari tagihan harus dikonfirmasi admin secara eksplisit dan tercatat.
- Bukti ditolak → pesanan kembali *Menunggu Pembayaran* dengan jatuh tempo baru.
- Pesanan dibatalkan → bukti yang masih antre otomatis ditolak. Refund maksimal = total diterima − refund sebelumnya.
- Kanal yang sudah punya riwayat pembayaran tidak bisa dihapus, hanya dinonaktifkan. Minimal satu kanal aktif.

## Rancangan tabel (untuk backend / PostgreSQL)

Disiapkan untuk dibahas dengan pemegang `schema.sql`. Nama kolom mengikuti tipe di `src/types/index.ts`.

```sql
CREATE TYPE payment_term   AS ENUM ('lunas', 'dp');
CREATE TYPE payment_stage  AS ENUM ('lunas', 'dp', 'pelunasan');
CREATE TYPE payment_method AS ENUM ('bank', 'qris', 'ewallet');
CREATE TYPE payment_status AS ENUM ('menunggu', 'diterima', 'ditolak');

CREATE TABLE payment_accounts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  metode      payment_method NOT NULL,
  nama        VARCHAR(60)  NOT NULL,
  nomor       VARCHAR(40)  NOT NULL,
  atas_nama   VARCHAR(100) NOT NULL,
  gambar_url  TEXT,
  aktif       BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE payment_settings (               -- satu baris
  id               SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  batas_bayar_jam  INT NOT NULL DEFAULT 24 CHECK (batas_bayar_jam BETWEEN 1 AND 168),
  dp_persen        INT NOT NULL DEFAULT 50 CHECK (dp_persen BETWEEN 10 AND 90),
  minimal_dp       BIGINT NOT NULL DEFAULT 1000000 CHECK (minimal_dp >= 0)
);

CREATE TABLE invoices (
  no            VARCHAR(20) PRIMARY KEY,                 -- INV-2612-0001
  order_kode    VARCHAR(20) NOT NULL REFERENCES orders(kode),
  termin        payment_term  NOT NULL,
  tahap         payment_stage NOT NULL,
  nominal_dasar BIGINT NOT NULL CHECK (nominal_dasar > 0),
  kode_unik     SMALLINT NOT NULL CHECK (kode_unik BETWEEN 0 AND 499),
  dibuat        TIMESTAMPTZ NOT NULL DEFAULT now(),
  jatuh_tempo   TIMESTAMPTZ NOT NULL,
  diperpanjang  INT NOT NULL DEFAULT 0
);
CREATE INDEX ON invoices (order_kode);

CREATE TABLE payments (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_no       VARCHAR(20) NOT NULL REFERENCES invoices(no),
  tahap            payment_stage NOT NULL,
  nominal          BIGINT NOT NULL,          -- yang harus ditransfer
  account_id       UUID NOT NULL REFERENCES payment_accounts(id),
  bukti_url        TEXT NOT NULL,
  status           payment_status NOT NULL DEFAULT 'menunggu',
  nominal_diterima BIGINT,
  alasan           TEXT,
  dibuat           TIMESTAMPTZ NOT NULL DEFAULT now(),
  diproses_pada    TIMESTAMPTZ,
  diproses_oleh    UUID REFERENCES users(id),
  CHECK (status <> 'diterima' OR nominal_diterima IS NOT NULL),
  CHECK (status <> 'ditolak'  OR alasan IS NOT NULL)
);
-- Satu bukti menunggu per tagihan
CREATE UNIQUE INDEX one_pending_per_invoice ON payments (invoice_no) WHERE status = 'menunggu';

CREATE TABLE refunds (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_kode  VARCHAR(20) NOT NULL REFERENCES orders(kode),
  jumlah      BIGINT NOT NULL CHECK (jumlah > 0),
  alasan      TEXT NOT NULL,
  waktu       TIMESTAMPTZ NOT NULL DEFAULT now(),
  oleh        UUID NOT NULL REFERENCES users(id)
);

ALTER TABLE orders ADD COLUMN diverifikasi_pada TIMESTAMPTZ, ADD COLUMN lunas_pada TIMESTAMPTZ;
```

Bagian yang menunjukkan kemampuan basis data:

- **Transaksi**: verifikasi = `UPDATE payments` + `UPDATE orders` + (untuk DP) `INSERT invoices` pelunasan dalam satu transaksi.
- **Partial unique index**: `one_pending_per_invoice` menegakkan satu bukti antre per tagihan.
- **Job terjadwal** (pg_cron atau cron backend) tiap 5 menit:
  `UPDATE orders SET status = 'dibatalkan' WHERE status = 'menunggu_pembayaran' AND kode IN (SELECT order_kode FROM invoices WHERE jatuh_tempo < now())`.
- **View laporan**: kas masuk per bulan = `SUM(nominal_diterima)` dari `payments` berstatus diterima, dikurangi `refunds`.

## Pengujian manual (akun di README)

1. Pelanggan → pesanan `FL-261108-0005`: pilih bayar penuh/DP, pilih kanal, unggah gambar bukti.
2. Admin → Pembayaran: bukti muncul di antrean. Ubah nominal agar beda → tombol terima terkunci sampai dicentang.
3. Pesanan `FL-261020-0004` (DP): coba ubah ke Dikirim → ditolak karena belum lunas. Pelanggan unggah pelunasan, admin terima, lalu bisa dikirim.
4. Admin perpanjang/biarkan jatuh tempo lewat (ubah `batas bayar` jadi 1 jam lalu terbitkan tagihan baru) → pesanan batal otomatis.
5. Batalkan pesanan yang sudah dibayar → catat refund → cek Owner → Keuangan.
6. Buka invoice/kwitansi → Cetak / simpan PDF.
