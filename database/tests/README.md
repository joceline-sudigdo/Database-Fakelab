# Uji database FAKELAB

| File | Isi | Cara menjalankan |
|---|---|---|
| [`../test_supabase.sql`](../test_supabase.sql) | Uji fungsional satu alur pesanan → tagihan → bukti → verifikasi → stok (dibatalkan di akhir) | Supabase SQL Editor atau `psql -f` |
| [`benchmark_index.sql`](benchmark_index.sql) | EXPLAIN ANALYZE 8 query aplikasi pada 100.000 pesanan, sebelum vs sesudah index. Memakai schema terpisah `bench_fakelab` yang dihapus di akhir, jadi aman juga di Supabase | Supabase SQL Editor atau `psql -f` |
| [`../../server/scripts/uji-db.ts`](../../server/scripts/uji-db.ts) | Semua uji di atas + konkurensi dua sesi sungguhan (K1–K4) + isolation level dan anomali (I1–I6). Menyalakan PostgreSQL sekali-pakai sendiri | `cd server` lalu `npm run uji:db` |
| [`hasil/hasil-uji-db.md`](hasil/hasil-uji-db.md) | Hasil terakhir `npm run uji:db` (ditulis ulang setiap kali dijalankan) | – |
| [`DEMO_DUA_SESI.md`](DEMO_DUA_SESI.md) + `demo_siapkan.sql` / `demo_hapus.sql` | Panduan demo langsung dua jendela psql untuk presentasi | lihat panduan |

Konkurensi tidak bisa diuji di Supabase SQL Editor karena setiap eksekusi langsung di-commit, sehingga dua transaksi tidak
bisa dibiarkan terbuka bersamaan. Karena itu uji K dan I memakai koneksi `pg` sungguhan (otomatis) atau dua jendela psql (manual).
