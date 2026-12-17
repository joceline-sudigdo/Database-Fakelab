-- =====================================================================
-- FAKELAB — Benchmark index dengan EXPLAIN ANALYZE (sebelum vs sesudah index)
--
-- Tujuan: membuktikan bahwa index di schema.sql benar-benar dipakai planner
-- dan mempercepat query yang dijalankan aplikasi, pada volume data besar.
--
-- Cara kerja (aman untuk database mana pun, termasuk Supabase):
--   1. Membuat schema terpisah bench_fakelab berisi salinan struktur 7 tabel
--      (CREATE TABLE ... LIKE public.x) TANPA index sekunder dan TANPA trigger.
--      Tabel asli di schema public tidak dibaca, tidak dikunci, tidak diubah.
--   2. Mengisi data sintetis dengan generate_series (default 100.000 pesanan).
--   3. Menjalankan 10 query aplikasi dengan EXPLAIN (ANALYZE) → "tanpa index".
--   4. Membuat index yang SAMA PERSIS dengan schema.sql dan schema_lanjutan.sql
--      (termasuk GIN trigram dan materialized view laporan), ANALYZE, lalu
--      menjalankan ulang query yang sama → "dengan index". Query 10 setelah
--      optimasi membaca materialized view, bukan menghitung ulang semua pesanan.
--   5. Menghapus schema bench_fakelab dan menampilkan tabel hasil.
--
-- Jalankan: psql -d fakelab -f database/tests/benchmark_index.sql
--           atau tempel seluruh isi file ke Supabase SQL Editor lalu Run.
-- Skala data bisa diubah di baris "skala" pada bagian 2 (100000 ≈ 15–40 detik).
-- Setiap query diukur 3 kali; yang dilaporkan waktu tercepat (mengurangi efek cache).
-- =====================================================================

DROP SCHEMA IF EXISTS bench_fakelab CASCADE;
CREATE SCHEMA bench_fakelab;

-- ---------------------------------------------------------------------
-- 1. Struktur: salinan kolom, default, CHECK, kolom terhitung. Tanpa index/trigger/FK.
--    Primary key ditambahkan agar join berbasis id tetap realistis.
-- ---------------------------------------------------------------------
CREATE TABLE bench_fakelab.users           (LIKE public.users           INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
CREATE TABLE bench_fakelab.orders          (LIKE public.orders          INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
CREATE TABLE bench_fakelab.order_items     (LIKE public.order_items     INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
CREATE TABLE bench_fakelab.invoices        (LIKE public.invoices        INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING GENERATED);
CREATE TABLE bench_fakelab.payments        (LIKE public.payments        INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
CREATE TABLE bench_fakelab.payment_accounts(LIKE public.payment_accounts INCLUDING DEFAULTS INCLUDING CONSTRAINTS);
CREATE TABLE bench_fakelab.stock_movements (LIKE public.stock_movements INCLUDING DEFAULTS INCLUDING CONSTRAINTS);

ALTER TABLE bench_fakelab.users            ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.orders           ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.order_items      ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.invoices         ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.payments         ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.payment_accounts ADD PRIMARY KEY (id);
ALTER TABLE bench_fakelab.stock_movements  ADD PRIMARY KEY (id);

-- ---------------------------------------------------------------------
-- 2. Data sintetis. Id diisi eksplisit agar sequence tabel asli tidak terpakai.
--    Komposisi mendekati kondisi toko yang sudah berjalan lama: sebagian besar
--    pesanan selesai dan lunas, hanya sedikit yang masih antre.
-- ---------------------------------------------------------------------
CREATE TEMP TABLE bench_param AS
SELECT 100000 AS skala;       -- ← ubah di sini: jumlah pesanan

INSERT INTO bench_fakelab.payment_accounts(id, metode, nama, nomor, atas_nama, urutan) VALUES
 (1, 'bank', 'BCA', '0000000000', 'FAKELAB', 1),
 (2, 'ewallet', 'DANA', '080000000000', 'FAKELAB', 2);

-- Pelanggan: 1 akun per 20 pesanan
INSERT INTO bench_fakelab.users(id, nama, email, password_hash, role, created_at)
SELECT g, 'Pelanggan ' || g, 'p' || g || '@bench.test', 'x', 'customer',
       now() - make_interval(days => (random() * 720)::int)
  FROM generate_series(1, (SELECT skala / 20 FROM bench_param)) g;

-- Pesanan: 2 tahun ke belakang. 0,2% menunggu verifikasi, 0,5% menunggu pembayaran,
-- 2% diproses, sisanya selesai / dibatalkan.
INSERT INTO bench_fakelab.orders(id, kode, user_id, mode, status, estimasi_total, harga_final,
                                 penerima_nama, penerima_telepon, alamat, kota, kode_pos, created_at, updated_at)
SELECT g,
       'FKL-B' || lpad(g::text, 8, '0'),
       1 + (g % (SELECT skala / 20 FROM bench_param)),
       CASE WHEN g % 5 = 0 THEN 'mau_nawar' ELSE 'langsung_bayar' END::order_mode,
       CASE WHEN g % 500 = 0 THEN 'menunggu_verifikasi'
            WHEN g % 200 = 1 THEN 'menunggu_pembayaran'
            WHEN g % 50  = 2 THEN 'diproses'
            WHEN g % 20  = 3 THEN 'dibatalkan'
            ELSE 'selesai' END::order_status,
       500000 + (g % 400) * 5000,
       NULL,
       'Penerima ' || g, '0812' || lpad(g::text, 8, '0'), 'Jl. Uji ' || g, 'Malang', '65141',
       now() - make_interval(mins => ((SELECT skala FROM bench_param) - g) * 10),
       now() - make_interval(mins => ((SELECT skala FROM bench_param) - g) * 10)
  FROM generate_series(1, (SELECT skala FROM bench_param)) g;

-- Item: 1 item per pesanan
INSERT INTO bench_fakelab.order_items(id, order_id, product_id, fabric_id, technique_id, print_size_kode, print_area,
                                      warna_kain, unit_price, quantity, subtotal, price_snapshot)
SELECT o.id, o.id, 1, 1, 1, 'A4', 'front_chest', '#000000', 63000, 24, o.estimasi_total, '{}'
  FROM bench_fakelab.orders o;

-- Tagihan: 1 per pesanan. Yang masih antre → terbuka (nominal dibuat unik agar lolos
-- partial unique index), yang dibatalkan → kedaluwarsa, sisanya lunas.
INSERT INTO bench_fakelab.invoices(id, no, order_id, tahap, nominal_dasar, kode_unik, status, jatuh_tempo, lunas_pada, dibuat_pada)
SELECT o.id,
       'INV-B-' || lpad(o.id::text, 8, '0'),
       o.id, 'penuh',
       CASE WHEN o.status IN ('menunggu_pembayaran', 'menunggu_verifikasi') THEN 1000000 + o.id ELSE o.estimasi_total END,
       1 + (o.id % 499),
       CASE WHEN o.status IN ('menunggu_pembayaran', 'menunggu_verifikasi') THEN 'terbuka'
            WHEN o.status = 'dibatalkan' THEN 'kedaluwarsa'
            ELSE 'lunas' END::invoice_status,
       o.created_at + interval '24 hours',
       CASE WHEN o.status IN ('diproses', 'selesai') THEN o.created_at + interval '3 hours' END,
       o.created_at
  FROM bench_fakelab.orders o;

-- Pembayaran: untuk tagihan lunas (diterima) dan pesanan yang menunggu verifikasi (menunggu)
INSERT INTO bench_fakelab.payments(id, invoice_id, account_id, bukti_url, bukti_nama, bukti_mime, status,
                                   nominal_diterima, diajukan_pada, diproses_pada, diproses_oleh)
SELECT i.id, i.id, 1 + (i.id % 2), 'orders/' || i.id || '/bukti.png', 'bukti.png', 'image/png',
       CASE WHEN i.status = 'lunas' THEN 'diterima' ELSE 'menunggu' END::payment_status,
       CASE WHEN i.status = 'lunas' THEN i.nominal_tagihan END,
       i.dibuat_pada + interval '2 hours',
       CASE WHEN i.status = 'lunas' THEN i.dibuat_pada + interval '3 hours' END,
       CASE WHEN i.status = 'lunas' THEN 1 END
  FROM bench_fakelab.invoices i
  JOIN bench_fakelab.orders o ON o.id = i.order_id
 WHERE i.status = 'lunas' OR o.status = 'menunggu_verifikasi';

-- Mutasi stok: 3 per pesanan, tersebar di 1.000 bahan
INSERT INTO bench_fakelab.stock_movements(id, material_id, jenis, qty, delta_on_hand, delta_reserved,
                                          saldo_on_hand, saldo_reserved, harga_satuan, order_id, catatan, waktu)
SELECT g,
       (1 + (g::bigint * 7919) % 1000)::int,
       (ARRAY['reservasi', 'pemakaian', 'pembelian'])[1 + g % 3]::movement_type,
       12,
       (ARRAY[0, -12, 12])[1 + g % 3],     -- delta on_hand sesuai jenis (CHECK: tidak boleh dua-duanya 0)
       (ARRAY[12, -12, 0])[1 + g % 3],     -- delta reserved
       100, 0, 30000,
       1 + (g / 3) % (SELECT skala FROM bench_param),
       'bench',
       now() - make_interval(mins => ((SELECT skala FROM bench_param) * 3 - g) * 3)
  FROM generate_series(1, (SELECT skala * 3 FROM bench_param)) g;

ANALYZE bench_fakelab.users, bench_fakelab.orders, bench_fakelab.order_items, bench_fakelab.invoices,
        bench_fakelab.payments, bench_fakelab.payment_accounts, bench_fakelab.stock_movements;

-- ---------------------------------------------------------------------
-- 3. Alat ukur
-- ---------------------------------------------------------------------
-- Menjalankan EXPLAIN (ANALYZE, FORMAT JSON) n kali; mengembalikan waktu tercepat dan
-- ringkasan cara akses tabel (Seq Scan / Index Scan nama_index / Bitmap ...).
CREATE OR REPLACE FUNCTION pg_temp.ukur(p_sql TEXT, p_ulang INT DEFAULT 3,
                                        OUT ms NUMERIC, OUT rencana TEXT, OUT baris BIGINT)
LANGUAGE plpgsql AS $$
DECLARE
    v_plan JSONB;
    v_ms   NUMERIC;
BEGIN
    ms := NULL;
    FOR i IN 1..p_ulang LOOP
        EXECUTE 'EXPLAIN (ANALYZE, FORMAT JSON) ' || p_sql INTO v_plan;
        v_ms := (v_plan -> 0 ->> 'Execution Time')::numeric;
        IF ms IS NULL OR v_ms < ms THEN
            ms := v_ms;
        END IF;
    END LOOP;
    ms := round(ms, 3);
    baris := (v_plan -> 0 -> 'Plan' ->> 'Actual Rows')::bigint;
    -- Semua node yang membaca tabel bench_fakelab, urut seperti di rencana
    SELECT string_agg(
               (n ->> 'Node Type')
               || COALESCE(' ' || (n ->> 'Index Name'), '')
               || COALESCE(' on ' || (n ->> 'Relation Name'), ''), ' + ')
      INTO rencana
      FROM jsonb_path_query(v_plan, 'strict $.**') n
     WHERE jsonb_typeof(n) = 'object'
       AND (n ? 'Relation Name' OR n ->> 'Node Type' = 'Bitmap Index Scan')
       AND (n ->> 'Relation Name') IS DISTINCT FROM 'payment_accounts';
END $$;

CREATE TEMP TABLE bench_query (
    no      INT PRIMARY KEY,
    fitur   TEXT,     -- di mana query ini dipakai aplikasi
    idx     TEXT,     -- index yang diuji
    sql     TEXT,
    sql_dengan TEXT   -- jika diisi: query pengganti setelah optimasi (mis. membaca materialized view)
);

-- Nilai parameter diambil dari data yang ada, sama untuk sebelum dan sesudah index.
INSERT INTO bench_query(no, fitur, idx, sql) VALUES
 (1, 'Antrean verifikasi pembayaran (admin)', 'idx_payments_queue (status, diajukan_pada)',
  $q$SELECT p.id, i.no, o.kode, u.nama, i.nominal_tagihan, pa.nama, p.diajukan_pada
       FROM bench_fakelab.payments p
       JOIN bench_fakelab.invoices i          ON i.id = p.invoice_id
       JOIN bench_fakelab.orders o            ON o.id = i.order_id
       JOIN bench_fakelab.users u             ON u.id = o.user_id
       JOIN bench_fakelab.payment_accounts pa ON pa.id = p.account_id
      WHERE p.status = 'menunggu'
      ORDER BY p.diajukan_pada
      LIMIT 50$q$),
 (2, 'Riwayat pesanan milik pelanggan', 'idx_orders_user (user_id)',
  $q$SELECT id, kode, status, estimasi_total, created_at
       FROM bench_fakelab.orders WHERE user_id = 1234 ORDER BY created_at DESC$q$),
 (3, 'Buka detail pesanan dari kode', 'orders_kode_key (UNIQUE kode)',
  $q$SELECT * FROM bench_fakelab.orders WHERE kode = 'FKL-B00054321'$q$),
 (4, 'Item dalam satu pesanan', 'idx_order_items_order (order_id)',
  $q$SELECT * FROM bench_fakelab.order_items WHERE order_id = 54321$q$),
 (5, 'Tagihan milik satu pesanan', 'idx_invoices_order (order_id)',
  $q$SELECT * FROM bench_fakelab.invoices WHERE order_id = 54321$q$),
 (6, 'Penjadwal kedaluwarsa (pg_cron, tiap menit)', 'idx_invoices_due (status, jatuh_tempo)',
  $q$SELECT id, order_id FROM bench_fakelab.invoices
      WHERE status = 'terbuka' AND tahap IN ('penuh', 'dp') AND jatuh_tempo < now()$q$),
 (7, 'Filter pesanan per status (admin)', 'idx_orders_status (status)',
  $q$SELECT id, kode, created_at FROM bench_fakelab.orders WHERE status = 'menunggu_verifikasi'$q$),
 (8, 'Riwayat mutasi satu bahan (50 terakhir)', 'idx_movements_material (material_id, waktu)',
  $q$SELECT * FROM bench_fakelab.stock_movements WHERE material_id = 321 ORDER BY waktu DESC LIMIT 50$q$);

-- Dari database/schema_lanjutan.sql: index trigram dan materialized view
INSERT INTO bench_query VALUES
 (9, 'Cari pesanan: nama penerima mengandung kata (ILIKE ''%…%'')', 'idx_orders_cari (GIN pg_trgm)',
  $q$SELECT id, kode, penerima_nama FROM bench_fakelab.orders WHERE penerima_nama ILIKE '%54321%'$q$, NULL),
 (10, 'Laporan omzet bulanan (owner)', 'MATERIALIZED VIEW + unique index',
  $q$SELECT date_trunc('month', o.created_at)::date AS bulan, count(*) AS pesanan, sum(oi.subtotal) AS omzet
       FROM bench_fakelab.orders o JOIN bench_fakelab.order_items oi ON oi.order_id = o.id
      WHERE o.status = 'selesai' GROUP BY 1 ORDER BY 1$q$,
  $q$SELECT bulan, pesanan, omzet FROM bench_fakelab.mv_omzet_bulanan ORDER BY bulan$q$);

CREATE TEMP TABLE bench_hasil (
    no INT, fitur TEXT, idx TEXT,
    ms_tanpa NUMERIC, rencana_tanpa TEXT,
    ms_dengan NUMERIC, rencana_dengan TEXT,
    baris BIGINT
);

-- ---------------------------------------------------------------------
-- 4. Ukur TANPA index sekunder
-- ---------------------------------------------------------------------
INSERT INTO bench_hasil(no, fitur, idx, ms_tanpa, rencana_tanpa, baris)
SELECT q.no, q.fitur, q.idx, u.ms, u.rencana, u.baris
  FROM bench_query q CROSS JOIN LATERAL pg_temp.ukur(q.sql) u;

-- ---------------------------------------------------------------------
-- 5. Buat index — definisi identik dengan database/schema.sql — lalu ukur ulang
-- ---------------------------------------------------------------------
CREATE TEMP TABLE bench_index_waktu (idx TEXT, ms NUMERIC);

CREATE OR REPLACE FUNCTION pg_temp.buat_index(p_nama TEXT, p_ddl TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    t0 TIMESTAMPTZ := clock_timestamp();
BEGIN
    EXECUTE p_ddl;
    INSERT INTO bench_index_waktu
    VALUES (p_nama, round(extract(epoch FROM clock_timestamp() - t0)::numeric * 1000, 1));
END $$;

SELECT pg_temp.buat_index('idx_payments_queue',     'CREATE INDEX idx_payments_queue ON bench_fakelab.payments(status, diajukan_pada)');
SELECT pg_temp.buat_index('idx_orders_user',        'CREATE INDEX idx_orders_user ON bench_fakelab.orders(user_id)');
SELECT pg_temp.buat_index('orders_kode_key',        'CREATE UNIQUE INDEX orders_kode_key ON bench_fakelab.orders(kode)');
SELECT pg_temp.buat_index('idx_order_items_order',  'CREATE INDEX idx_order_items_order ON bench_fakelab.order_items(order_id)');
SELECT pg_temp.buat_index('idx_invoices_order',     'CREATE INDEX idx_invoices_order ON bench_fakelab.invoices(order_id)');
SELECT pg_temp.buat_index('idx_invoices_due',       'CREATE INDEX idx_invoices_due ON bench_fakelab.invoices(status, jatuh_tempo)');
SELECT pg_temp.buat_index('idx_orders_status',      'CREATE INDEX idx_orders_status ON bench_fakelab.orders(status)');
SELECT pg_temp.buat_index('idx_movements_material', 'CREATE INDEX idx_movements_material ON bench_fakelab.stock_movements(material_id, waktu)');
-- Dari schema_lanjutan.sql. Index trigram hanya dibuat jika ekstensi pg_trgm terpasang.
SELECT pg_temp.buat_index('idx_orders_cari',
       format('CREATE INDEX idx_orders_cari ON bench_fakelab.orders USING gin (kode %1$I.gin_trgm_ops, penerima_nama %1$I.gin_trgm_ops)', n.nspname))
  FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'pg_trgm';
SELECT pg_temp.buat_index('mv_omzet_bulanan', (SELECT 'CREATE MATERIALIZED VIEW bench_fakelab.mv_omzet_bulanan AS ' || sql FROM bench_query WHERE no = 10));
SELECT pg_temp.buat_index('uq_mv_omzet_bulanan', 'CREATE UNIQUE INDEX uq_mv_omzet_bulanan ON bench_fakelab.mv_omzet_bulanan(bulan)');

ANALYZE bench_fakelab.orders, bench_fakelab.order_items, bench_fakelab.invoices,
        bench_fakelab.payments, bench_fakelab.stock_movements, bench_fakelab.mv_omzet_bulanan;

UPDATE bench_hasil h
   SET ms_dengan = u.ms, rencana_dengan = u.rencana
  FROM bench_query q CROSS JOIN LATERAL pg_temp.ukur(COALESCE(q.sql_dengan, q.sql)) u
 WHERE q.no = h.no;

-- Ukuran tabel dan index (biaya penyimpanan index)
CREATE TEMP TABLE bench_ukuran AS
SELECT c.relname AS tabel,
       (SELECT count(*) FROM pg_index x WHERE x.indrelid = c.oid) AS jumlah_index,
       c.reltuples::bigint AS baris,
       pg_size_pretty(pg_table_size(c.oid))   AS ukuran_data,
       pg_size_pretty(pg_indexes_size(c.oid)) AS ukuran_index
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
 WHERE n.nspname = 'bench_fakelab' AND c.relkind = 'r';

-- ---------------------------------------------------------------------
-- 6. Bersihkan, lalu tampilkan hasil
-- ---------------------------------------------------------------------
DROP SCHEMA bench_fakelab CASCADE;

-- (a) Ukuran data uji — jalankan baris ini sendiri jika ingin melihatnya:
--     SELECT * FROM bench_ukuran ORDER BY tabel;
-- (b) Lama pembuatan index:
--     SELECT * FROM bench_index_waktu;

SELECT h.no,
       h.fitur,
       h.idx                                   AS index_diuji,
       h.ms_tanpa                              AS ms_tanpa_index,
       h.ms_dengan                             AS ms_dengan_index,
       CASE WHEN h.ms_dengan > 0 THEN round(h.ms_tanpa / h.ms_dengan, 1) END AS lebih_cepat_x,
       h.rencana_tanpa,
       h.rencana_dengan,
       h.baris                                 AS baris_hasil,
       (SELECT skala FROM bench_param)         AS jumlah_pesanan
  FROM bench_hasil h
 ORDER BY h.no;
