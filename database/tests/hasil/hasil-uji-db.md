# Hasil Uji Database FAKELAB

Dibuat otomatis oleh `server/scripts/uji-db.ts` (`npm run uji:db` di folder `server`) pada 17/12/2026, 23.11.28 WIB.
PostgreSQL 17.12, database sekali-pakai lokal (schema.sql + seed_stok.sql + schema_lanjutan.sql). Lama seluruh uji: 15.0 detik.

| Kelompok | Lulus |
|---|---|
| Fungsional | 21/21 (+1 dilewati) |
| Konkurensi | 5/5 |
| Isolasi | 6/6 |
| Lanjutan | 21/21 |

## 1. Uji fungsional

Skenario `database/test_supabase.sql`: satu alur pesanan → tagihan → bukti → verifikasi → stok, semuanya dibatalkan di akhir.

| Uji | Yang diharapkan | Hasil | Keterangan |
|---|---|---|---|
| F1. 29 tabel ada | LULUS | LULUS | 29 tabel |
| F2. 9 view ada | LULUS | LULUS | 9 view |
| F3. 33 fungsi ada | LULUS | LULUS | 33 fungsi |
| F4. Zona waktu Asia/Jakarta | LULUS | LULUS | Asia/Jakarta (jika GAGAL: buka tab SQL Editor baru lalu jalankan ulang) |
| F5. Job pg_cron expire-invoices aktif | LULUS | DILEWATI | Ekstensi pg_cron hanya ada di Supabase; jalankan test_supabase.sql di SQL Editor Supabase untuk uji ini. |
| F6. Pembelian bahan → stok + pengeluaran otomatis | LULUS | LULUS | - |
| F7. Tagihan otomatis + kode unik | LULUS | LULUS | INV-2612-0001 Rp1511618 |
| F8. Ganti termin ke DP 50% | LULUS | LULUS | Rp755949 |
| F9. QRIS dinamis berisi nominal tagihan | LULUS | LULUS | - |
| F10. Unggah bukti → menunggu_verifikasi | LULUS | LULUS | - |
| F11. Bukti kedua saat masih menunggu ditolak | LULUS | LULUS | duplicate key value violates unique constraint "uq_payments_waiting" |
| F12. Nominal salah ditolak | LULUS | LULUS | NOMINAL_TIDAK_SESUAI: tagihan 755949, masuk 700000 |
| F13. Stok kaos L kurang → verifikasi batal | LULUS | LULUS | STOK_KURANG: UJI Kaos Hitam L: butuh 12, tersedia 10, kurang 2 |
| F14. Verifikasi → diproses + bahan direservasi | LULUS | LULUS | reserved kaos L = 12.000 |
| F15. Verifikasi ganda ditolak | LULUS | LULUS | SUDAH_DIPROSES: pembayaran 1 sudah diproses |
| F16. Dikirim sebelum lunas ditolak | LULUS | LULUS | BELUM_LUNAS: pesanan FKL-UJI-0001 belum lunas |
| F17. Tagihan pelunasan terbit otomatis | LULUS | LULUS | INV-2612-0002 |
| F18. Lunas → dikirim, stok dipotong | LULUS | LULUS | on_hand kaos L = 3.000 |
| F19. Mutasi stok tidak bisa diubah | LULUS | LULUS | MUTASI_TERKUNCI: stock_movements hanya boleh INSERT |
| F20. Refund melebihi uang masuk ditolak | LULUS | LULUS | REFUND_MELEBIHI: diterima 1511833, sudah direfund 0, diminta 99999999 |
| F21. Tagihan lewat batas → kedaluwarsa + pesanan batal | LULUS | LULUS | 1 tagihan |
| F22. Data uji sudah dibersihkan | LULUS | LULUS | - |

## 2. Uji konkurensi

Setiap uji membuka beberapa koneksi PostgreSQL sungguhan yang berjalan bersamaan. Pada uji langkah demi langkah, "menunggu kunci" dibuktikan dari `pg_stat_activity.wait_event_type = 'Lock'` milik sesi kedua.

| Uji | Yang diharapkan | Hasil | Keterangan |
|---|---|---|---|
| K1. Stok kaos M tersisa 10; pesanan X butuh 8 dan Y butuh 6 diverifikasi bersamaan | X diproses; Y menunggu kunci lalu ditolak STOK_KURANG; reserved = 8, stok tidak minus | LULUS | B menunggu kunci baris (transactionid): ya. A: sukses. B: STOK_KURANG: UJI-K Kaos Hitam M #1: butuh 6, tersedia 2, kurang 4. Akhir: on_hand 10, reserved 8, X diproses, Y menunggu_verifikasi. |
| K2. 50 putaran paralel: X butuh M4+L4, Y butuh L3+M3, stok M5 dan L5 | Setiap putaran tepat satu sukses dan satu STOK_KURANG; 0 deadlock; 0 stok minus | LULUS | 50/50 putaran sesuai. Deadlock: 0. Pelanggaran stok: 0. Pemenang: admin A 42×, admin B 8×. |
| K3a. Verifikasi ganda, langkah demi langkah | B menunggu kunci, lalu SUDAH_DIPROSES; tagihan lunas 1 kali; pelaku tercatat admin A | LULUS | B menunggu kunci: ya. B: SUDAH_DIPROSES: pembayaran 106 sudah diproses. Tagihan lunas: 1, riwayat "diproses": 1, diproses_oleh = admin A: ya. |
| K3b. Verifikasi ganda 20 putaran paralel | Setiap putaran: satu sukses, satu SUDAH_DIPROSES, tagihan lunas tepat 1 | LULUS | 20/20 putaran sesuai. |
| K4. 20 transaksi bersamaan meminta nomor invoice; 5 di-rollback | 15 nomor tersimpan berurutan tanpa lompatan dan tanpa duplikat | LULUS | Nomor tersimpan: INV-2612-0124 s.d. INV-2612-0138 (15 nomor, penghitung 123 → 138). Total waktu 629 ms: transaksi antre di baris penghitung. |

## 3. Isolation level dan anomali

I1, I4 (READ COMMITTED), dan I5 (REPEATABLE READ) sengaja memperlihatkan anomali. Uji dinyatakan LULUS jika perilaku PostgreSQL sesuai teori. I2, I3, I5 (SERIALIZABLE), dan I6 memperlihatkan cara mencegahnya. Itulah alasan fungsi uang dan stok FAKELAB memakai `SELECT ... FOR UPDATE` berurutan, ditambah CHECK sebagai jaring pengaman.

| Uji | Yang diharapkan | Hasil | Keterangan |
|---|---|---|---|
| I1. Dua sesi membaca saldo 100 lalu masing-masing menambah 10, tanpa kunci (READ COMMITTED) | Anomali lost update muncul: saldo akhir 110, seharusnya 120 | LULUS | Saldo akhir 110. Tambahan dari sesi A tertimpa oleh sesi B. Pola inilah yang dihindari fungsi stok dan pembayaran. |
| I2. Skenario I1 dengan SELECT ... FOR UPDATE | Sesi B menunggu sampai A selesai, lalu membaca 110; saldo akhir 120 | LULUS | B menunggu kunci: ya; B membaca 110; saldo akhir 120. |
| I3. Skenario I1 di REPEATABLE READ tanpa kunci | Sesi B ditolak SQLSTATE 40001 (could not serialize); setelah diulang saldo akhir 120 | LULUS | B menunggu kunci: ya; B ditolak: 40001 could not serialize access due to concurrent update; setelah retry saldo 120. |
| I4. Sesi A membaca dua kali; di antaranya sesi B mengubah saldo 100 → 150 dan commit | READ COMMITTED: bacaan kedua berubah (100 → 150). REPEATABLE READ: tetap 100 (snapshot) | LULUS | READ COMMITTED: 100 → 150. REPEATABLE READ: 100 → 100. |
| I5. Dua owner bersamaan menonaktifkan kanal berbeda; masing-masing mengecek "masih ada ≥ 2 kanal aktif" | REPEATABLE READ: write skew, kanal aktif tinggal 0. SERIALIZABLE: satu transaksi ditolak 40001, kanal aktif tetap 1 | LULUS | REPEATABLE READ → kanal aktif 0. SERIALIZABLE → kanal aktif 1; ditolak: 40001 could not serialize access due to read/write dependencies among transactions. |
| I6. Aplikasi bug melewati fungsi stok: dua sesi sama-sama melihat tersedia 10, lalu menambah reserved 8 dan 6 | Sesi kedua ditolak CHECK (SQLSTATE 23514); reserved 8 ≤ on_hand 10 | LULUS | Keduanya melihat tersedia 10/10. B menunggu kunci: ya; B: 23514 new row for relation "materials" violates check constraint "materials_check". Akhir: on_hand 10, reserved 8. |

## 4. Fitur lanjutan (`database/schema_lanjutan.sql`)

Stored procedure (CALL, parameter OUT, retry deadlock, COMMIT di dalam procedure), materialized view laporan dengan REFRESH CONCURRENTLY, tutup buku harian yang terkunci, audit log JSONB, pencarian trigram/full-text, serta keamanan berlapis: role least-privilege, column privilege, Row Level Security, dan fungsi SECURITY DEFINER. Uji L8–L10 dijalankan dengan `SET ROLE` sehingga hak akses benar-benar diperiksa PostgreSQL.

| Uji | Yang diharapkan | Hasil | Keterangan |
|---|---|---|---|
| L1. CALL sp_verifikasi_pembayaran oleh admin | OUT: nomor invoice + status diproses; stok dipesan; pelaku tercatat | LULUS | o_invoice_no=INV-2612-0139, o_status=diproses, o_percobaan=1; reserved=12; diproses_oleh=admin A |
| L1b. CALL sp_verifikasi_pembayaran oleh pelanggan | DILARANG | LULUS | DILARANG: pengguna 3 bukan admin/owner aktif |
| L2. CALL sp_ubah_status_pesanan diproses → dikirim | Riwayat berisi catatan resi dan admin B | LULUS | o_status_lama=diproses; riwayat: dikirim, "Resi JNE UJI-123", oleh admin B |
| L2b. CALL sp_ubah_status_pesanan dikirim → pending | TRANSISI_ILEGAL (trigger tetap menjaga) | LULUS | TRANSISI_ILEGAL: dikirim → pending |
| L3. Materialized view laporan + CALL analitik.sp_refresh_laporan() | Sebelum refresh angka lama; sesudah refresh omzet naik sebesar pesanan yang selesai | LULUS | omzet kaos bulan ini: 0 → (pesanan selesai, belum refresh) 0 → (sesudah refresh) 778000; refresh: mv_kas_harian 8.8 ms, mv_penjualan_bulanan 9.6 ms, mv_produk_terlaris 8.9 ms |
| L4. Laporan sedang dibaca: REFRESH CONCURRENTLY vs REFRESH biasa | CONCURRENTLY langsung selesai; REFRESH biasa menunggu sampai pembaca selesai | LULUS | CONCURRENTLY: selesai 23 ms; biasa: menunggu kunci (relation), lanjut setelah pembaca COMMIT |
| L5. CALL analitik.sp_tutup_buku (COMMIT per hari, idempoten) | Dua hari tertutup; kas kemarin memuat pembayaran; dijalankan ulang tidak menggandakan | LULUS | kemarin: kas_masuk=777790, laba_kotor=777790, pembayaran=1; baris setelah CALL kedua: 2 |
| L5b. Mengubah hari yang sudah ditutup | PERIODE_DITUTUP | LULUS | PERIODE_DITUTUP: tutup buku 2026-12-16 tidak bisa diubah atau dihapus |
| L5c. Menutup hari yang belum selesai | PERIODE_BELUM_SELESAI | LULUS | PERIODE_BELUM_SELESAI: hanya hari sampai 2026-12-16 yang bisa ditutup |
| L5d. CALL procedure ber-COMMIT dari dalam BEGIN ...  | Ditolak 2D000: COMMIT di procedure hanya boleh di transaksi teratas | LULUS | 2D000 invalid transaction termination |
| L6. Admin menaikkan harga produk | Audit mencatat kolom harga_dasar saja, nilai lama/baru, dan pelakunya | LULUS | UPDATE kolom=["harga_dasar"] lama={"harga_dasar":50000} baru={"harga_dasar":55000} oleh=admin A |
| L6b. UPDATE tanpa perubahan nilai; ganti password | Tidak dicatat; password dicatat "berubah" tanpa nilainya | LULUS | UPDATE tanpa perubahan: 0 baris audit baru; ganti password: kolom=["password_hash"], nilai hash ikut tersimpan: tidak |
| L6c. Menghapus log audit (bahkan oleh pemilik database) | AUDIT_TERKUNCI | LULUS | AUDIT_TERKUNCI: log audit hanya boleh ditambah |
| L7. Query pencarian bahan backend (ILIKE '%kata%') | Dapat dilayani index GIN trigram idx_materials_cari | LULUS | Rencana: BitmapOr dari Bitmap Index Scan idx_materials_cari (B-tree tidak bisa untuk %kata%) |
| L7b. SELECT cari_produk('hodie') dan cari_produk('kaos') | Salah ketik tetap menemukan Hoodie; kata utuh lewat full-text | LULUS | 'hodie' → Hoodie Pullover (mirip ejaan, 0.63); 'kaos' → Kaos Oversize Boxy, UJI-K Kaos RRB18C |
| L8. Alur lengkap sebagai role fakelab_app | Pesanan → tagihan → bukti → verifikasi → stok dipesan tetap berjalan | LULUS | tanpa hak UPDATE stok/tagihan pun berhasil, karena lewat fungsi SECURITY DEFINER; reserved=12 |
| L8b. fakelab_app mengubah stok/tagihan/pembayaran/mutasi langsung | Ditolak 42501 (permission denied); kolom stok_minimum tetap boleh | LULUS | UPDATE materials SET on_hand = on_hand + 100: 42501; UPDATE invoices SET status = 'lunas': 42501; UPDATE payments SET status = 'diterima': 42501; DELETE FROM stock_movements: 42501; UPDATE stok_minimum: boleh |
| L9. Role fakelab_laporan | Boleh baca laporan; tidak boleh baca data pelanggan atau memanggil fungsi transaksi | LULUS | baca laporan: boleh; SELECT users: 42501 permission denied for table users; fungsi transaksi: 42501 permission denied for function fn_release_order |
| L10. Pelanggan membaca orders/users/invoices (RLS) | Hanya baris miliknya sendiri | LULUS | orders terlihat 126 dari 127 (milik sendiri 126); milik pelanggan lain: 0; akun terlihat: 1; tagihan terlihat: 126 |
| L10b. Pelanggan membaca kolom rahasia / mengubah harga / memalsukan pemilik | Ditolak 42501 (column privilege dan policy RLS); membuat pesanan sendiri tetap boleh | LULUS | SELECT password_hash FROM users: 42501; SELECT qris_payload FROM payment_accounts: 42501; UPDATE orders SET harga_final: 42501; INSERT pesanan atas nama pelanggan lain: 42501 RLS; pesanan sendiri: boleh |
| L11. Fungsi inti fn_/trg_ | Semua SECURITY DEFINER dengan search_path tetap; tidak ada yang bisa dipanggil role PUBLIC | LULUS | 33/33 SECURITY DEFINER + search_path; terbuka untuk PUBLIC: 0 |

## 5. Benchmark index dan materialized view (`database/tests/benchmark_index.sql`)

Data sintetis 100.000 pesanan di schema terpisah. Waktu = Execution Time tercepat dari 3 kali EXPLAIN ANALYZE. Baris 10: sebelum = menghitung dari tabel pesanan, sesudah = membaca materialized view.

| No | Query aplikasi | Index | Tanpa index (ms) | Dengan index (ms) | Lebih cepat | Rencana tanpa index | Rencana dengan index |
|---|---|---|---|---|---|---|---|
| 1 | Antrean verifikasi pembayaran (admin) | idx_payments_queue (status, diajukan_pada) | 32.608 | 0.226 | 144.3× | Seq Scan on payments + Index Scan invoices_pkey on invoices + Index Scan orders_pkey on orders + Index Scan users_pkey on users | Index Scan idx_payments_queue on payments + Index Scan invoices_pkey on invoices + Index Scan orders_pkey on orders + Index Scan users_pkey on users |
| 2 | Riwayat pesanan milik pelanggan | idx_orders_user (user_id) | 6.710 | 0.028 | 239.6× | Seq Scan on orders | Bitmap Heap Scan on orders + Bitmap Index Scan idx_orders_user |
| 3 | Buka detail pesanan dari kode | orders_kode_key (UNIQUE kode) | 8.001 | 0.009 | 889.0× | Seq Scan on orders | Index Scan orders_kode_key on orders |
| 4 | Item dalam satu pesanan | idx_order_items_order (order_id) | 7.768 | 0.008 | 971.0× | Seq Scan on order_items | Index Scan idx_order_items_order on order_items |
| 5 | Tagihan milik satu pesanan | idx_invoices_order (order_id) | 5.864 | 0.008 | 733.0× | Seq Scan on invoices | Index Scan idx_invoices_order on invoices |
| 6 | Penjadwal kedaluwarsa (pg_cron, tiap menit) | idx_invoices_due (status, jatuh_tempo) | 9.782 | 0.309 | 31.7× | Seq Scan on invoices | Bitmap Heap Scan on invoices + Bitmap Index Scan idx_invoices_due |
| 7 | Filter pesanan per status (admin) | idx_orders_status (status) | 8.238 | 0.067 | 123.0× | Seq Scan on orders | Index Scan idx_orders_status on orders |
| 8 | Riwayat mutasi satu bahan (50 terakhir) | idx_movements_material (material_id, waktu) | 33.499 | 0.027 | 1240.7× | Seq Scan on stock_movements | Index Scan idx_movements_material on stock_movements |
| 9 | Cari pesanan: nama penerima mengandung kata (ILIKE '%…%') | idx_orders_cari (GIN pg_trgm) | 25.257 | 0.033 | 765.4× | Seq Scan on orders | Bitmap Heap Scan on orders + Bitmap Index Scan idx_orders_cari |
| 10 | Laporan omzet bulanan (owner) | MATERIALIZED VIEW + unique index | 96.438 | 0.011 | 8767.1× | Seq Scan on order_items + Seq Scan on orders | Seq Scan on mv_omzet_bulanan |
