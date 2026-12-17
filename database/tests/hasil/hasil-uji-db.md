# Hasil Uji Database FAKELAB

Dibuat otomatis oleh `server/scripts/uji-db.ts` (`npm run uji:db` di folder `server`) pada 17/12/2026, 22.36.39 WIB.
PostgreSQL 17.12, database sekali-pakai lokal (schema.sql + seed_stok.sql). Lama seluruh uji: 28.2 detik.

| Kelompok | Lulus |
|---|---|
| Fungsional | 21/21 (+1 dilewati) |
| Konkurensi | 5/5 |
| Isolasi | 6/6 |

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
| F7. Tagihan otomatis + kode unik | LULUS | LULUS | INV-2612-0001 Rp1511807 |
| F8. Ganti termin ke DP 50% | LULUS | LULUS | Rp755776 |
| F9. QRIS dinamis berisi nominal tagihan | LULUS | LULUS | - |
| F10. Unggah bukti → menunggu_verifikasi | LULUS | LULUS | - |
| F11. Bukti kedua saat masih menunggu ditolak | LULUS | LULUS | duplicate key value violates unique constraint "uq_payments_waiting" |
| F12. Nominal salah ditolak | LULUS | LULUS | NOMINAL_TIDAK_SESUAI: tagihan 755776, masuk 700000 |
| F13. Stok kaos L kurang → verifikasi batal | LULUS | LULUS | STOK_KURANG: UJI Kaos Hitam L: butuh 12, tersedia 10, kurang 2 |
| F14. Verifikasi → diproses + bahan direservasi | LULUS | LULUS | reserved kaos L = 12.000 |
| F15. Verifikasi ganda ditolak | LULUS | LULUS | SUDAH_DIPROSES: pembayaran 1 sudah diproses |
| F16. Dikirim sebelum lunas ditolak | LULUS | LULUS | BELUM_LUNAS: pesanan FKL-UJI-0001 belum lunas |
| F17. Tagihan pelunasan terbit otomatis | LULUS | LULUS | INV-2612-0002 |
| F18. Lunas → dikirim, stok dipotong | LULUS | LULUS | on_hand kaos L = 3.000 |
| F19. Mutasi stok tidak bisa diubah | LULUS | LULUS | MUTASI_TERKUNCI: stock_movements hanya boleh INSERT |
| F20. Refund melebihi uang masuk ditolak | LULUS | LULUS | REFUND_MELEBIHI: diterima 1511615, sudah direfund 0, diminta 99999999 |
| F21. Tagihan lewat batas → kedaluwarsa + pesanan batal | LULUS | LULUS | 1 tagihan |
| F22. Data uji sudah dibersihkan | LULUS | LULUS | - |

## 2. Uji konkurensi

Setiap uji membuka beberapa koneksi PostgreSQL sungguhan yang berjalan bersamaan. Pada uji langkah demi langkah, "menunggu kunci" dibuktikan dari `pg_stat_activity.wait_event_type = 'Lock'` milik sesi kedua.

| Uji | Yang diharapkan | Hasil | Keterangan |
|---|---|---|---|
| K1. Stok kaos M tersisa 10; pesanan X butuh 8 dan Y butuh 6 diverifikasi bersamaan | X diproses; Y menunggu kunci lalu ditolak STOK_KURANG; reserved = 8, stok tidak minus | LULUS | B menunggu kunci baris (transactionid): ya. A: sukses. B: STOK_KURANG: UJI-K Kaos Hitam M #1: butuh 6, tersedia 2, kurang 4. Akhir: on_hand 10, reserved 8, X diproses, Y menunggu_verifikasi. |
| K2. 50 putaran paralel: X butuh M4+L4, Y butuh L3+M3, stok M5 dan L5 | Setiap putaran tepat satu sukses dan satu STOK_KURANG; 0 deadlock; 0 stok minus | LULUS | 50/50 putaran sesuai. Deadlock: 0. Pelanggaran stok: 0. Pemenang: admin A 36×, admin B 14×. |
| K3a. Verifikasi ganda, langkah demi langkah | B menunggu kunci, lalu SUDAH_DIPROSES; tagihan lunas 1 kali; pelaku tercatat admin A | LULUS | B menunggu kunci: ya. B: SUDAH_DIPROSES: pembayaran 106 sudah diproses. Tagihan lunas: 1, riwayat "diproses": 1, diproses_oleh = admin A: ya. |
| K3b. Verifikasi ganda 20 putaran paralel | Setiap putaran: satu sukses, satu SUDAH_DIPROSES, tagihan lunas tepat 1 | LULUS | 20/20 putaran sesuai. |
| K4. 20 transaksi bersamaan meminta nomor invoice; 5 di-rollback | 15 nomor tersimpan berurutan tanpa lompatan dan tanpa duplikat | LULUS | Nomor tersimpan: INV-2612-0124 s.d. INV-2612-0138 (15 nomor, penghitung 123 → 138). Total waktu 654 ms: transaksi antre di baris penghitung. |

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

## 4. Benchmark index (`database/tests/benchmark_index.sql`)

Data sintetis 100.000 pesanan di schema terpisah. Waktu = Execution Time tercepat dari 3 kali EXPLAIN ANALYZE.

| No | Query aplikasi | Index | Tanpa index (ms) | Dengan index (ms) | Lebih cepat | Rencana tanpa index | Rencana dengan index |
|---|---|---|---|---|---|---|---|
| 1 | Antrean verifikasi pembayaran (admin) | idx_payments_queue (status, diajukan_pada) | 71.126 | 0.486 | 146.3× | Seq Scan on payments + Index Scan invoices_pkey on invoices + Index Scan orders_pkey on orders + Index Scan users_pkey on users | Index Scan idx_payments_queue on payments + Index Scan invoices_pkey on invoices + Index Scan orders_pkey on orders + Index Scan users_pkey on users |
| 2 | Riwayat pesanan milik pelanggan | idx_orders_user (user_id) | 11.353 | 0.047 | 241.6× | Seq Scan on orders | Bitmap Heap Scan on orders + Bitmap Index Scan idx_orders_user |
| 3 | Buka detail pesanan dari kode | orders_kode_key (UNIQUE kode) | 14.607 | 0.014 | 1043.4× | Seq Scan on orders | Index Scan orders_kode_key on orders |
| 4 | Item dalam satu pesanan | idx_order_items_order (order_id) | 10.728 | 0.015 | 715.2× | Seq Scan on order_items | Index Scan idx_order_items_order on order_items |
| 5 | Tagihan milik satu pesanan | idx_invoices_order (order_id) | 9.092 | 0.014 | 649.4× | Seq Scan on invoices | Index Scan idx_invoices_order on invoices |
| 6 | Penjadwal kedaluwarsa (pg_cron, tiap menit) | idx_invoices_due (status, jatuh_tempo) | 15.514 | 0.652 | 23.8× | Seq Scan on invoices | Bitmap Heap Scan on invoices + Bitmap Index Scan idx_invoices_due |
| 7 | Filter pesanan per status (admin) | idx_orders_status (status) | 10.401 | 0.110 | 94.6× | Seq Scan on orders | Index Scan idx_orders_status on orders |
| 8 | Riwayat mutasi satu bahan (50 terakhir) | idx_movements_material (material_id, waktu) | 71.270 | 0.046 | 1549.3× | Seq Scan on stock_movements | Index Scan idx_movements_material on stock_movements |
