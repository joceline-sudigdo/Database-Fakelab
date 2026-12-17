# Uji database FAKELAB

| File | Isi | Cara menjalankan |
|---|---|---|
| [`../test_supabase.sql`](../test_supabase.sql) | Uji fungsional satu alur pesanan → tagihan → bukti → verifikasi → stok (dibatalkan di akhir) | Supabase SQL Editor atau `psql -f` |
| [`../schema_lanjutan.sql`](../schema_lanjutan.sql) | Bukan uji, tetapi fitur yang diuji kelompok L: stored procedure, materialized view + REFRESH CONCURRENTLY, tutup buku harian, audit log JSONB, pencarian pg_trgm/full-text, role least-privilege + column privilege + Row Level Security. Dijalankan setelah `schema.sql`, idempoten | Supabase SQL Editor atau `psql -f` |
| [`benchmark_index.sql`](benchmark_index.sql) | EXPLAIN ANALYZE 10 query aplikasi pada 100.000 pesanan, sebelum vs sesudah index (termasuk GIN trigram dan materialized view laporan). Memakai schema terpisah `bench_fakelab` yang dihapus di akhir, jadi aman juga di Supabase | Supabase SQL Editor atau `psql -f` |
| [`../../server/scripts/uji-db.ts`](../../server/scripts/uji-db.ts) | Semua uji di atas + konkurensi dua sesi sungguhan (K1–K4) + isolation level dan anomali (I1–I6) + fitur lanjutan (L1–L11, termasuk uji hak akses dengan `SET ROLE`). Menyalakan PostgreSQL sekali-pakai sendiri | `cd server` lalu `npm run uji:db` |
| [`hasil/hasil-uji-db.md`](hasil/hasil-uji-db.md) | Hasil terakhir `npm run uji:db` (ditulis ulang setiap kali dijalankan) | – |
| [`DEMO_DUA_SESI.md`](DEMO_DUA_SESI.md) + `demo_siapkan.sql` / `demo_hapus.sql` | Panduan demo langsung dua jendela psql untuk presentasi | lihat panduan |

Konkurensi tidak bisa diuji di Supabase SQL Editor karena setiap eksekusi langsung di-commit, sehingga dua transaksi tidak
bisa dibiarkan terbuka bersamaan. Karena itu uji K dan I memakai koneksi `pg` sungguhan (otomatis) atau dua jendela psql (manual).
