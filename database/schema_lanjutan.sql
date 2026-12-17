-- =====================================================================
-- FAKELAB — Skema lanjutan (dijalankan SETELAH schema.sql, supabase_setup.sql, seed_stok.sql)
--
-- Menambah fitur basis data tingkat lanjut TANPA mengubah 29 tabel / 33 fungsi inti:
--   1. Stored procedure (CREATE PROCEDURE) untuk aksi admin, termasuk retry deadlock
--   2. Materialized view laporan + procedure refresh dengan COMMIT bertahap
--   3. Tutup buku harian: procedure dengan transaction control (COMMIT per hari), baris terkunci
--   4. Audit log generik (JSONB) untuk master data, pengaturan, kanal, dan akun
--   5. Pencarian: pg_trgm (ILIKE '%…%' memakai index GIN) dan full-text search produk
--   6. Keamanan berlapis: SECURITY DEFINER, role least-privilege, column privilege, Row Level Security
--
-- Objek baru ditempatkan di schema analitik (laporan) dan audit, serta procedure sp_* / fungsi cari_*
-- di public. Backend yang sekarang (terhubung sebagai pemilik tabel) tidak perlu diubah.
-- Idempoten: aman dijalankan ulang.
--
--   psql -d fakelab -f database/schema_lanjutan.sql     atau tempel ke Supabase SQL Editor lalu Run.
-- =====================================================================
BEGIN;

CREATE SCHEMA IF NOT EXISTS analitik;
CREATE SCHEMA IF NOT EXISTS audit;

-- #####################################################################
-- 1. STORED PROCEDURE untuk aksi admin
--    Procedure dipanggil dengan CALL dan mengembalikan nilai lewat parameter OUT.
--    Isinya tetap memanggil fungsi inti, jadi aturan bisnis tidak diduplikasi.
-- #####################################################################

-- Verifikasi pembayaran oleh admin: cek peran, catat pelaku (SET LOCAL), ulangi otomatis bila deadlock.
--   CALL sp_verifikasi_pembayaran(<payment_id>, <nominal_masuk>, <admin_id>, false, NULL, NULL, NULL, NULL);
CREATE OR REPLACE PROCEDURE sp_verifikasi_pembayaran(
    p_payment          INT,
    p_nominal          INT,
    p_admin            INT,
    p_paksa            BOOLEAN,
    p_catatan          TEXT,
    OUT o_invoice_no   VARCHAR,
    OUT o_status       order_status,
    OUT o_percobaan    INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_inv invoices;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_admin AND role IN ('admin', 'owner') AND aktif) THEN
        RAISE EXCEPTION 'DILARANG: pengguna % bukan admin/owner aktif', p_admin;
    END IF;
    PERFORM set_config('app.user_id', p_admin::text, true);
    o_percobaan := 0;
    LOOP
        o_percobaan := o_percobaan + 1;
        BEGIN                                    -- subtransaksi: hanya bagian ini yang dibatalkan saat deadlock
            v_inv := fn_verify_payment(p_payment, p_nominal, COALESCE(p_paksa, false), p_catatan);
            EXIT;
        EXCEPTION WHEN deadlock_detected THEN
            IF o_percobaan >= 3 THEN
                RAISE;
            END IF;
            PERFORM pg_sleep(0.05 * o_percobaan);
        END;
    END LOOP;
    o_invoice_no := v_inv.no;
    SELECT status INTO o_status FROM orders WHERE id = v_inv.order_id;
END $$;

-- Ubah status pesanan oleh admin, dengan catatan yang masuk ke order_status_history.
--   CALL sp_ubah_status_pesanan('FKL-…', 'dikirim', <admin_id>, 'Resi JNE …', NULL, NULL);
CREATE OR REPLACE PROCEDURE sp_ubah_status_pesanan(
    p_kode             VARCHAR,
    p_status           order_status,
    p_admin            INT,
    p_catatan          TEXT,
    OUT o_status_lama  order_status,
    OUT o_riwayat_id   INT)
LANGUAGE plpgsql AS $$
DECLARE
    v_order INT;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_admin AND role IN ('admin', 'owner') AND aktif) THEN
        RAISE EXCEPTION 'DILARANG: pengguna % bukan admin/owner aktif', p_admin;
    END IF;
    PERFORM set_config('app.user_id', p_admin::text, true);
    PERFORM set_config('app.status_note', COALESCE(p_catatan, ''), true);
    SELECT id, status INTO v_order, o_status_lama FROM orders WHERE kode = p_kode FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TIDAK_DITEMUKAN: pesanan %', p_kode;
    END IF;
    UPDATE orders SET status = p_status WHERE id = v_order;     -- trigger: transisi, lunas, tagihan, stok
    SELECT max(id) INTO o_riwayat_id FROM order_status_history WHERE order_id = v_order;
    PERFORM set_config('app.status_note', '', true);
END $$;

-- #####################################################################
-- 2. MATERIALIZED VIEW laporan owner
--    Hasil agregasi disimpan; halaman laporan membaca tabel kecil, bukan menghitung ulang
--    seluruh pesanan. Unique index wajib agar bisa REFRESH ... CONCURRENTLY (pembaca tidak terkunci).
-- #####################################################################
DROP MATERIALIZED VIEW IF EXISTS analitik.mv_penjualan_bulanan;
CREATE MATERIALIZED VIEW analitik.mv_penjualan_bulanan AS
SELECT bulan, kategori, nama_kategori, jumlah_pesanan, unit, omzet,
       round(omzet::numeric / NULLIF(unit, 0))                                      AS rata_rata_per_unit,
       -- window function: omzet berjalan per kategori dan pangsa kategori dalam bulan itu
       SUM(omzet) OVER (PARTITION BY kategori ORDER BY bulan)::bigint               AS omzet_kumulatif_kategori,
       round(100.0 * omzet / NULLIF(SUM(omzet) OVER (PARTITION BY bulan), 0), 1)    AS pangsa_bulan_persen
FROM (
    SELECT date_trunc('month', o.created_at)::date AS bulan,
           pc.kode                                 AS kategori,
           pc.nama                                 AS nama_kategori,
           COUNT(DISTINCT o.id)                    AS jumlah_pesanan,
           SUM(oi.quantity)::bigint                AS unit,
           SUM(oi.subtotal)::bigint                AS omzet
      FROM orders o
      JOIN order_items oi        ON oi.order_id = o.id
      JOIN products p            ON p.id = oi.product_id
      JOIN product_categories pc ON pc.id = p.category_id
     WHERE o.status = 'selesai'
     GROUP BY 1, 2, 3
) x;
CREATE UNIQUE INDEX uq_mv_penjualan_bulanan ON analitik.mv_penjualan_bulanan(bulan, kategori);

DROP MATERIALIZED VIEW IF EXISTS analitik.mv_produk_terlaris;
CREATE MATERIALIZED VIEW analitik.mv_produk_terlaris AS
SELECT bulan, product_id, nama, unit, omzet,
       RANK() OVER (PARTITION BY bulan ORDER BY unit DESC)  AS peringkat_unit,
       RANK() OVER (PARTITION BY bulan ORDER BY omzet DESC) AS peringkat_omzet
FROM (
    SELECT date_trunc('month', o.created_at)::date AS bulan, p.id AS product_id, p.nama,
           SUM(oi.quantity)::bigint AS unit, SUM(oi.subtotal)::bigint AS omzet
      FROM orders o
      JOIN order_items oi ON oi.order_id = o.id
      JOIN products p     ON p.id = oi.product_id
     WHERE o.status = 'selesai'
     GROUP BY 1, 2, 3
) x;
CREATE UNIQUE INDEX uq_mv_produk_terlaris ON analitik.mv_produk_terlaris(bulan, product_id);

DROP MATERIALIZED VIEW IF EXISTS analitik.mv_kas_harian;
CREATE MATERIALIZED VIEW analitik.mv_kas_harian AS
SELECT tanggal,
       kas_masuk::bigint                                                AS kas_masuk,
       refund::bigint                                                   AS refund,
       pengeluaran::bigint                                              AS pengeluaran,
       (kas_masuk - refund - pengeluaran)::bigint                       AS arus_bersih,
       SUM(kas_masuk - refund - pengeluaran) OVER (ORDER BY tanggal)::bigint AS saldo_kumulatif,
       round(AVG(kas_masuk) OVER (ORDER BY tanggal ROWS BETWEEN 6 PRECEDING AND CURRENT ROW))::bigint
                                                                        AS rata_rata_masuk_7_hari
FROM v_cash_daily
WHERE tanggal IS NOT NULL;
CREATE UNIQUE INDEX uq_mv_kas_harian ON analitik.mv_kas_harian(tanggal);

CREATE TABLE IF NOT EXISTS analitik.status_refresh (
    mv          TEXT        PRIMARY KEY,
    terakhir    TIMESTAMPTZ NOT NULL,
    durasi_ms   NUMERIC     NOT NULL,
    jumlah_baris BIGINT     NOT NULL
);

-- Refresh semua laporan. COMMIT setelah setiap view → kunci dilepas lebih cepat dan kegagalan satu
-- view tidak membatalkan view yang sudah selesai. Jalankan sebagai perintah tunggal (bukan di dalam BEGIN):
--   CALL analitik.sp_refresh_laporan();
CREATE OR REPLACE PROCEDURE analitik.sp_refresh_laporan()
LANGUAGE plpgsql AS $$
DECLARE
    v_mv TEXT;
    t0   TIMESTAMPTZ;
    n    BIGINT;
BEGIN
    FOREACH v_mv IN ARRAY ARRAY['mv_penjualan_bulanan', 'mv_produk_terlaris', 'mv_kas_harian'] LOOP
        t0 := clock_timestamp();
        EXECUTE format('REFRESH MATERIALIZED VIEW CONCURRENTLY analitik.%I', v_mv);
        EXECUTE format('SELECT count(*) FROM analitik.%I', v_mv) INTO n;
        INSERT INTO analitik.status_refresh VALUES
            (v_mv, clock_timestamp(), round(extract(epoch FROM clock_timestamp() - t0)::numeric * 1000, 1), n)
        ON CONFLICT (mv) DO UPDATE
           SET terakhir = EXCLUDED.terakhir, durasi_ms = EXCLUDED.durasi_ms, jumlah_baris = EXCLUDED.jumlah_baris;
        COMMIT;
    END LOOP;
END $$;

-- #####################################################################
-- 3. TUTUP BUKU HARIAN
--    Ringkasan kas per hari dibekukan. Baris yang sudah ditutup tidak bisa diubah atau dihapus,
--    sehingga laporan bulan lalu tetap sama walaupun ada perubahan data di kemudian hari.
-- #####################################################################
CREATE TABLE IF NOT EXISTS analitik.tutup_buku_harian (
    tanggal              DATE        PRIMARY KEY,
    kas_masuk            BIGINT      NOT NULL CHECK (kas_masuk >= 0),
    refund               BIGINT      NOT NULL CHECK (refund >= 0),
    pengeluaran          BIGINT      NOT NULL CHECK (pengeluaran >= 0),
    laba_kotor           BIGINT      GENERATED ALWAYS AS (kas_masuk - refund - pengeluaran) STORED,
    jumlah_pembayaran    INT         NOT NULL CHECK (jumlah_pembayaran >= 0),
    jumlah_pesanan_baru  INT         NOT NULL CHECK (jumlah_pesanan_baru >= 0),
    ditutup_pada         TIMESTAMPTZ NOT NULL DEFAULT now(),
    ditutup_oleh         INT         REFERENCES public.users(id)
);

CREATE OR REPLACE FUNCTION analitik.trg_tutup_buku_kunci() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'PERIODE_DITUTUP: tutup buku % tidak bisa diubah atau dihapus', OLD.tanggal;
END $$;
DROP TRIGGER IF EXISTS tutup_buku_kunci ON analitik.tutup_buku_harian;
CREATE TRIGGER tutup_buku_kunci BEFORE UPDATE OR DELETE ON analitik.tutup_buku_harian
    FOR EACH ROW EXECUTE FUNCTION analitik.trg_tutup_buku_kunci();

-- Menutup setiap hari dalam rentang, satu transaksi per hari (COMMIT di dalam loop).
-- Hari yang sudah ditutup dilewati (idempoten). Hari ini dan yang akan datang ditolak.
--   CALL analitik.sp_tutup_buku(current_date - 7, current_date - 1, <owner_id>);
CREATE OR REPLACE PROCEDURE analitik.sp_tutup_buku(p_dari DATE, p_sampai DATE, p_oleh INT DEFAULT NULL)
LANGUAGE plpgsql AS $$
DECLARE
    d DATE;
BEGIN
    IF p_sampai >= current_date THEN
        RAISE EXCEPTION 'PERIODE_BELUM_SELESAI: hanya hari sampai % yang bisa ditutup', current_date - 1;
    END IF;
    IF p_dari > p_sampai THEN
        RAISE EXCEPTION 'DATA_TIDAK_VALID: tanggal awal % setelah tanggal akhir %', p_dari, p_sampai;
    END IF;
    FOR i IN 0 .. (p_sampai - p_dari) LOOP
        d := p_dari + i;
        INSERT INTO analitik.tutup_buku_harian(tanggal, kas_masuk, refund, pengeluaran,
                                               jumlah_pembayaran, jumlah_pesanan_baru, ditutup_oleh)
        SELECT d,
               COALESCE((SELECT SUM(nominal_diterima) FROM public.payments
                          WHERE status = 'diterima' AND diproses_pada::date = d), 0),
               COALESCE((SELECT SUM(jumlah) FROM public.refunds  WHERE waktu::date = d), 0),
               COALESCE((SELECT SUM(jumlah) FROM public.expenses WHERE tanggal = d), 0),
               (SELECT count(*) FROM public.payments WHERE status = 'diterima' AND diproses_pada::date = d),
               (SELECT count(*) FROM public.orders WHERE created_at::date = d),
               p_oleh
        ON CONFLICT (tanggal) DO NOTHING;
        COMMIT;
    END LOOP;
END $$;

-- #####################################################################
-- 4. AUDIT LOG
--    Satu fungsi trigger generik untuk banyak tabel. Data disimpan sebagai JSONB; untuk UPDATE
--    hanya kolom yang berubah. password_hash tidak pernah ikut tersimpan (hanya ditandai berubah).
-- #####################################################################
CREATE TABLE IF NOT EXISTS audit.log_perubahan (
    id             BIGSERIAL   PRIMARY KEY,
    waktu          TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    tabel          TEXT        NOT NULL,
    operasi        TEXT        NOT NULL CHECK (operasi IN ('INSERT', 'UPDATE', 'DELETE')),
    kunci          JSONB       NOT NULL,
    kolom_berubah  TEXT[],
    data_lama      JSONB,
    data_baru      JSONB,
    oleh           INT,                                  -- users.id dari SET LOCAL app.user_id
    db_user        TEXT        NOT NULL DEFAULT session_user,
    txid           BIGINT      NOT NULL DEFAULT txid_current()
);
CREATE INDEX IF NOT EXISTS idx_audit_tabel_waktu ON audit.log_perubahan(tabel, waktu DESC);
CREATE INDEX IF NOT EXISTS idx_audit_kunci       ON audit.log_perubahan USING gin (kunci jsonb_path_ops);

CREATE OR REPLACE FUNCTION audit.trg_catat() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_lama  JSONB := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) - 'password_hash' END;
    v_baru  JSONB := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) - 'password_hash' END;
    v_baris JSONB;
    v_kolom TEXT[];
BEGIN
    v_baris := COALESCE(v_baru, v_lama);
    IF TG_OP = 'UPDATE' THEN
        SELECT array_agg(k ORDER BY k) INTO v_kolom
          FROM jsonb_object_keys(v_baru) k
         WHERE v_baru -> k IS DISTINCT FROM v_lama -> k;
        IF to_jsonb(OLD) ? 'password_hash'
           AND to_jsonb(OLD) ->> 'password_hash' IS DISTINCT FROM to_jsonb(NEW) ->> 'password_hash' THEN
            v_kolom := array_append(v_kolom, 'password_hash');
        END IF;
        IF v_kolom IS NULL THEN
            RETURN NULL;                                     -- UPDATE tanpa perubahan nilai: tidak dicatat
        END IF;
        SELECT jsonb_object_agg(k, v_lama -> k) FILTER (WHERE v_lama ? k),
               jsonb_object_agg(k, v_baru -> k) FILTER (WHERE v_baru ? k)
          INTO v_lama, v_baru
          FROM unnest(v_kolom) k;
    END IF;
    INSERT INTO audit.log_perubahan(tabel, operasi, kunci, kolom_berubah, data_lama, data_baru, oleh)
    VALUES (TG_TABLE_NAME, TG_OP,
            jsonb_strip_nulls(jsonb_build_object('id', v_baris -> 'id', 'key', v_baris -> 'key', 'kode', v_baris -> 'kode')),
            v_kolom, v_lama, v_baru, public.fn_actor());
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION audit.trg_kunci() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'AUDIT_TERKUNCI: log audit hanya boleh ditambah';
END $$;
DROP TRIGGER IF EXISTS log_kunci ON audit.log_perubahan;
CREATE TRIGGER log_kunci BEFORE UPDATE OR DELETE ON audit.log_perubahan
    FOR EACH ROW EXECUTE FUNCTION audit.trg_kunci();
DROP TRIGGER IF EXISTS log_kunci_truncate ON audit.log_perubahan;
CREATE TRIGGER log_kunci_truncate BEFORE TRUNCATE ON audit.log_perubahan
    FOR EACH STATEMENT EXECUTE FUNCTION audit.trg_kunci();

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['products', 'fabrics', 'print_techniques', 'print_sizes', 'discount_tiers',
                             'store_settings', 'payment_accounts', 'users'] LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS audit_log ON public.%I', t);
        EXECUTE format('CREATE TRIGGER audit_log AFTER INSERT OR UPDATE OR DELETE ON public.%I
                        FOR EACH ROW EXECUTE FUNCTION audit.trg_catat()', t);
    END LOOP;
END $$;

-- #####################################################################
-- 5. PENCARIAN
--    B-tree tidak bisa dipakai untuk ILIKE '%kata%'. Index GIN trigram (pg_trgm) bisa.
--    Index ini langsung mempercepat query backend yang sudah ada (pencarian bahan di stock.routes.ts).
-- #####################################################################
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_trgm') THEN
        CREATE SCHEMA IF NOT EXISTS extensions;
        CREATE EXTENSION pg_trgm WITH SCHEMA extensions;
    END IF;
END $$;

DO $$
DECLARE
    s TEXT := (SELECT n.nspname FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace
                WHERE e.extname = 'pg_trgm');
BEGIN
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_materials_cari ON public.materials
                    USING gin (kode %1$I.gin_trgm_ops, nama %1$I.gin_trgm_ops)', s);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_orders_cari ON public.orders
                    USING gin (kode %1$I.gin_trgm_ops, penerima_nama %1$I.gin_trgm_ops)', s);
    EXECUTE format('CREATE INDEX IF NOT EXISTS idx_users_cari ON public.users
                    USING gin (nama %1$I.gin_trgm_ops, email %1$I.gin_trgm_ops)', s);
END $$;

-- Full-text search produk (konfigurasi 'simple': tanpa stemming, cocok untuk bahasa Indonesia campur)
CREATE INDEX IF NOT EXISTS idx_products_fts ON public.products
    USING gin (to_tsvector('simple', nama || ' ' || COALESCE(deskripsi, '')));

-- Cari produk: cocok kata (full-text, diberi peringkat) ATAU mirip ejaan (trigram, tahan salah ketik).
--   SELECT * FROM cari_produk('hodie');
CREATE OR REPLACE FUNCTION cari_produk(p_q TEXT, p_batas INT DEFAULT 10)
RETURNS TABLE(id INT, nama VARCHAR, kategori VARCHAR, harga_dasar INT, skor REAL, cara TEXT)
LANGUAGE sql STABLE SET search_path = public, extensions, pg_temp AS $$
    WITH q AS (SELECT websearch_to_tsquery('simple', p_q) AS tsq)
    SELECT p.id, p.nama, pc.nama, p.harga_dasar,
           GREATEST(ts_rank(to_tsvector('simple', p.nama || ' ' || COALESCE(p.deskripsi, '')), q.tsq),
                    word_similarity(p_q, p.nama)) AS skor,
           CASE WHEN to_tsvector('simple', p.nama || ' ' || COALESCE(p.deskripsi, '')) @@ q.tsq
                THEN 'kata' ELSE 'mirip ejaan' END
      FROM products p
      JOIN product_categories pc ON pc.id = p.category_id
      CROSS JOIN q
     WHERE p.aktif
       AND (to_tsvector('simple', p.nama || ' ' || COALESCE(p.deskripsi, '')) @@ q.tsq
            OR word_similarity(p_q, p.nama) >= 0.5)   -- 0.5: "hodie"→Hoodie (0.63) lolos, "kaos"→Totebag Kanvas (0.40) tidak
     ORDER BY skor DESC, p.nama
     LIMIT p_batas
$$;

-- #####################################################################
-- 6. KEAMANAN BERLAPIS
-- #####################################################################

-- 6a. Fungsi inti berjalan dengan hak pemiliknya (SECURITY DEFINER) dan search_path tetap.
--     Dengan begitu role aplikasi tidak perlu hak UPDATE langsung atas stok, status tagihan, atau
--     status pembayaran: perubahan itu hanya mungkin lewat fungsi/trigger. search_path dikunci agar
--     fungsi tidak bisa dibajak lewat objek palsu di schema lain.
DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN SELECT p.oid::regprocedure AS sig
               FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname = 'public' AND p.proname ~ '^(fn|trg)_' AND p.prokind = 'f' LOOP
        EXECUTE format('ALTER FUNCTION %s SECURITY DEFINER SET search_path = public, pg_temp', f.sig);
    END LOOP;
END $$;

-- Tidak ada fungsi/procedure FAKELAB yang bisa dipanggil sembarang role. Hak diberikan eksplisit di bawah.
-- (Fungsi milik ekstensi, misalnya pg_trgm, dibiarkan apa adanya.)
DO $$
DECLARE
    f RECORD;
BEGIN
    FOR f IN SELECT p.oid::regprocedure AS sig, p.prokind
               FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
              WHERE n.nspname IN ('public', 'analitik', 'audit')
                AND NOT EXISTS (SELECT 1 FROM pg_depend d
                                 WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e') LOOP
        EXECUTE format('REVOKE EXECUTE ON %s %s FROM PUBLIC',
                       CASE f.prokind WHEN 'p' THEN 'PROCEDURE' ELSE 'FUNCTION' END, f.sig);
    END LOOP;
END $$;

-- 6b. Role (NOLOGIN = role grup; akun login dibuat terpisah lalu dimasukkan ke role ini):
--     fakelab_app        backend: CRUD biasa, tetapi uang dan stok hanya lewat fungsi
--     fakelab_pelanggan  akses langsung pelanggan: hanya baris miliknya sendiri (RLS)
--     fakelab_laporan    owner/BI: hanya laporan, tanpa data pribadi
DO $$
DECLARE
    r TEXT;
BEGIN
    FOREACH r IN ARRAY ARRAY['fakelab_app', 'fakelab_pelanggan', 'fakelab_laporan'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = r) THEN
            EXECUTE format('CREATE ROLE %I NOLOGIN', r);
        END IF;
        BEGIN
            EXECUTE format('GRANT %I TO %I', r, current_user);   -- agar pemilik bisa SET ROLE untuk uji
        EXCEPTION WHEN OTHERS THEN
            NULL;
        END;
    END LOOP;
END $$;
ALTER ROLE fakelab_laporan SET default_transaction_read_only = on;

-- ---------- fakelab_app ----------
GRANT USAGE ON SCHEMA public, analitik TO fakelab_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO fakelab_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO fakelab_app;
GRANT EXECUTE ON ALL ROUTINES IN SCHEMA public TO fakelab_app;
GRANT SELECT ON ALL TABLES IN SCHEMA analitik TO fakelab_app;
GRANT EXECUTE ON PROCEDURE analitik.sp_refresh_laporan() TO fakelab_app;
-- Larangan PRD §15 ditegakkan oleh hak akses, bukan hanya disiplin kode:
--   stok hanya berubah lewat fn_stock_move; status tagihan/pembayaran hanya lewat fungsi pembayaran;
--   jejak audit (mutasi, riwayat status, reservasi, refund) tidak bisa diubah atau dihapus.
REVOKE UPDATE ON materials, invoices, payments, invoice_counters FROM fakelab_app;
GRANT  UPDATE (kode, nama, kelompok, satuan, product_id, fabric_id, warna, size, stok_minimum, aktif)
    ON materials TO fakelab_app;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE
    ON stock_movements, stock_reservations, order_status_history, invoices, invoice_counters FROM fakelab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON refunds, payments FROM fakelab_app;
REVOKE TRUNCATE ON ALL TABLES IN SCHEMA public FROM fakelab_app;

-- ---------- fakelab_laporan ----------
GRANT USAGE ON SCHEMA analitik TO fakelab_laporan;
GRANT SELECT ON ALL TABLES IN SCHEMA analitik TO fakelab_laporan;
GRANT USAGE ON SCHEMA public TO fakelab_laporan;
GRANT SELECT ON v_sales_recap, v_cash_daily, v_receivables, v_inventory_value, v_order_material_cost,
                v_material_stock TO fakelab_laporan;

-- ---------- fakelab_pelanggan ----------
GRANT USAGE ON SCHEMA public TO fakelab_pelanggan;
GRANT EXECUTE ON FUNCTION fn_actor(), fn_setting(TEXT) TO fakelab_pelanggan;   -- dipakai policy RLS
GRANT EXECUTE ON FUNCTION cari_produk(TEXT, INT) TO fakelab_pelanggan, fakelab_app;
GRANT SELECT ON products, product_categories, fabrics, fabric_categories, print_techniques,
                technique_categories, print_sizes, discount_tiers, store_settings, portfolio_items
    TO fakelab_pelanggan;
-- Column privilege: teks QRIS mentah dan password_hash tidak bisa dibaca pelanggan sama sekali
GRANT SELECT (id, metode, nama, nomor, atas_nama, gambar_url, aktif, urutan) ON payment_accounts TO fakelab_pelanggan;
GRANT SELECT (id, nama, email, telepon, role, aktif, created_at) ON users TO fakelab_pelanggan;
GRANT UPDATE (nama, telepon) ON users TO fakelab_pelanggan;
GRANT SELECT ON orders, order_items, order_item_sizes, order_status_history, invoices TO fakelab_pelanggan;
GRANT SELECT (id, invoice_id, account_id, metode, bukti_nama, bukti_mime, status, alasan, diajukan_pada, diproses_pada)
    ON payments TO fakelab_pelanggan;
-- Pelanggan hanya bisa mengisi kolom yang memang miliknya: tidak bisa mengisi harga_final, bahan_khusus,
-- status pembayaran, atau nominal diterima.
GRANT INSERT (kode, user_id, mode, status, catatan, estimasi_total, penerima_nama, penerima_telepon,
              alamat, kota, kode_pos) ON orders TO fakelab_pelanggan;
GRANT INSERT (order_id, product_id, fabric_id, technique_id, print_size_kode, print_area, side, warna_kain,
              artwork_url, artwork_transform, unit_price, quantity, discount_percent, film_fee, subtotal,
              price_snapshot) ON order_items TO fakelab_pelanggan;
GRANT INSERT ON order_item_sizes TO fakelab_pelanggan;
GRANT INSERT (invoice_id, account_id, bukti_url, bukti_nama, bukti_mime) ON payments TO fakelab_pelanggan;
GRANT USAGE ON SEQUENCE orders_id_seq, order_items_id_seq, payments_id_seq TO fakelab_pelanggan;

-- 6c. Row Level Security. Pemilik tabel (koneksi backend saat ini) tidak terkena RLS, jadi aplikasi
--     tetap berjalan seperti sebelumnya. Role anon/authenticated Supabase tetap tanpa policy (tertutup).
DO $$
DECLARE
    t TEXT;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS app_semua ON public.%I', t);
        EXECUTE format('CREATE POLICY app_semua ON public.%I TO fakelab_app USING (true) WITH CHECK (true)', t);
    END LOOP;
    FOREACH t IN ARRAY ARRAY['products', 'product_categories', 'fabrics', 'fabric_categories', 'print_techniques',
                             'technique_categories', 'print_sizes', 'discount_tiers', 'store_settings',
                             'portfolio_items'] LOOP
        EXECUTE format('DROP POLICY IF EXISTS pelanggan_katalog ON public.%I', t);
        EXECUTE format('CREATE POLICY pelanggan_katalog ON public.%I FOR SELECT TO fakelab_pelanggan USING (true)', t);
    END LOOP;
END $$;

DROP POLICY IF EXISTS pelanggan_kanal ON payment_accounts;
CREATE POLICY pelanggan_kanal ON payment_accounts FOR SELECT TO fakelab_pelanggan USING (aktif);

DROP POLICY IF EXISTS pelanggan_akun ON users;
CREATE POLICY pelanggan_akun ON users TO fakelab_pelanggan
    USING (id = fn_actor()) WITH CHECK (id = fn_actor());

DROP POLICY IF EXISTS pelanggan_pesanan_baca ON orders;
CREATE POLICY pelanggan_pesanan_baca ON orders FOR SELECT TO fakelab_pelanggan
    USING (user_id = fn_actor());
DROP POLICY IF EXISTS pelanggan_pesanan_buat ON orders;
CREATE POLICY pelanggan_pesanan_buat ON orders FOR INSERT TO fakelab_pelanggan
    WITH CHECK (user_id = fn_actor() AND status IN ('pending', 'menunggu_pembayaran'));

DROP POLICY IF EXISTS pelanggan_item ON order_items;
CREATE POLICY pelanggan_item ON order_items TO fakelab_pelanggan
    USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id))         -- orders sudah tersaring RLS
    WITH CHECK (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id));
DROP POLICY IF EXISTS pelanggan_ukuran ON order_item_sizes;
CREATE POLICY pelanggan_ukuran ON order_item_sizes TO fakelab_pelanggan
    USING (EXISTS (SELECT 1 FROM order_items oi WHERE oi.id = order_item_id))
    WITH CHECK (EXISTS (SELECT 1 FROM order_items oi WHERE oi.id = order_item_id));
DROP POLICY IF EXISTS pelanggan_riwayat ON order_status_history;
CREATE POLICY pelanggan_riwayat ON order_status_history FOR SELECT TO fakelab_pelanggan
    USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id));
DROP POLICY IF EXISTS pelanggan_tagihan ON invoices;
CREATE POLICY pelanggan_tagihan ON invoices FOR SELECT TO fakelab_pelanggan
    USING (EXISTS (SELECT 1 FROM orders o WHERE o.id = order_id));
DROP POLICY IF EXISTS pelanggan_bayar_baca ON payments;
CREATE POLICY pelanggan_bayar_baca ON payments FOR SELECT TO fakelab_pelanggan
    USING (EXISTS (SELECT 1 FROM invoices i WHERE i.id = invoice_id));
DROP POLICY IF EXISTS pelanggan_bayar_kirim ON payments;
CREATE POLICY pelanggan_bayar_kirim ON payments FOR INSERT TO fakelab_pelanggan
    WITH CHECK (EXISTS (SELECT 1 FROM invoices i WHERE i.id = invoice_id AND i.status = 'terbuka'));

-- #####################################################################
-- 7. PENJADWAL (opsional, hanya di Supabase/pg_cron). Jalankan manual setelah file ini, lalu cek
--    hasilnya di cron.job_run_details:
--   SELECT cron.schedule('refresh-laporan', '*/15 * * * *', 'CALL analitik.sp_refresh_laporan()');
--   SELECT cron.schedule('tutup-buku', '10 0 * * *', 'CALL analitik.sp_tutup_buku(current_date - 1, current_date - 1)');
-- #####################################################################

COMMIT;
