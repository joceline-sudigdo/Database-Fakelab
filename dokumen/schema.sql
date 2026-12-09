-- =====================================================================
-- FAKELAB — Skema PostgreSQL 16
-- BAGIAN 1: Database WEBSITE (storefront + panel admin/owner)  → ERD utama
-- BAGIAN 2: Lampiran modul AI "Radar Tren Produk" (semua kategori) → ERD lampiran
-- Versi 1.1 — 4 Desember 2026. Kamus data: 05-ERD.md
-- Jalankan: psql -U postgres -d fakelab -f schema.sql
-- =====================================================================

BEGIN;

-- #####################################################################
-- BAGIAN 1 — DATABASE WEBSITE
-- #####################################################################

CREATE TYPE user_role       AS ENUM ('customer', 'admin', 'owner');
CREATE TYPE order_mode      AS ENUM ('langsung_bayar', 'mau_nawar');
CREATE TYPE order_status    AS ENUM ('pending', 'perlu_klarifikasi', 'menunggu_pembayaran', 'menunggu_verifikasi',
                                     'diproses', 'dikirim', 'selesai', 'dibatalkan');
CREATE TYPE view_side       AS ENUM ('front', 'back');
CREATE TYPE print_area      AS ENUM ('front_chest', 'left_chest', 'back_a3', 'left_sleeve',
                                     'cap_front', 'cap_side', 'cap_back', 'bag_front', 'bag_back', 'wrap', 'one_side');
CREATE TYPE size_key        AS ENUM ('S', 'M', 'L', 'XL', '2XL', '3XL', 'ALL');
CREATE TYPE proof_status    AS ENUM ('menunggu', 'diterima', 'ditolak');

CREATE TABLE users (
    id             SERIAL PRIMARY KEY,
    nama           VARCHAR(100) NOT NULL,
    email          VARCHAR(150) NOT NULL UNIQUE,
    telepon        VARCHAR(20),
    password_hash  VARCHAR(255) NOT NULL,
    role           user_role    NOT NULL DEFAULT 'customer',
    aktif          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE product_categories (
    id    SERIAL PRIMARY KEY,
    kode  VARCHAR(20) NOT NULL UNIQUE,      -- tshirt, polo, kemeja, hoodie, outerwear, pants, headwear, totebag, tumbler
    nama  VARCHAR(50) NOT NULL
);

CREATE TABLE products (
    id                      SERIAL PRIMARY KEY,
    category_id             INT          NOT NULL REFERENCES product_categories(id),
    nama                    VARCHAR(120) NOT NULL,
    deskripsi               TEXT,
    harga_dasar             INT          NOT NULL CHECK (harga_dasar >= 0),
    minimal_order           INT          NOT NULL DEFAULT 12 CHECK (minimal_order > 0),
    estimasi_produksi_hari  INT          NOT NULL DEFAULT 14 CHECK (estimasi_produksi_hari > 0),
    gambar_url              VARCHAR(255),
    model_url               VARCHAR(255),
    stok                    INT          NOT NULL DEFAULT 0 CHECK (stok >= 0),
    stok_minimum            INT          NOT NULL DEFAULT 0 CHECK (stok_minimum >= 0),
    aktif                   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE fabrics (
    id         SERIAL PRIMARY KEY,
    nama       VARCHAR(80) NOT NULL UNIQUE,
    tambahan   INT         NOT NULL DEFAULT 0,      -- boleh negatif (lebih murah dari bahan standar)
    deskripsi  TEXT,
    aktif      BOOLEAN     NOT NULL DEFAULT TRUE
);

-- M:N bahan ↔ kategori. Bahan tanpa baris di sini = berlaku untuk semua kategori.
CREATE TABLE fabric_categories (
    fabric_id    INT NOT NULL REFERENCES fabrics(id) ON DELETE CASCADE,
    category_id  INT NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (fabric_id, category_id)
);

CREATE TABLE print_techniques (
    id         SERIAL PRIMARY KEY,
    nama       VARCHAR(80) NOT NULL UNIQUE,
    tambahan   INT         NOT NULL DEFAULT 0,
    deskripsi  TEXT,
    aktif      BOOLEAN     NOT NULL DEFAULT TRUE
);

CREATE TABLE technique_categories (
    technique_id INT NOT NULL REFERENCES print_techniques(id) ON DELETE CASCADE,
    category_id  INT NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
    PRIMARY KEY (technique_id, category_id)
);

CREATE TABLE print_sizes (
    kode      VARCHAR(10) PRIMARY KEY,           -- A3, A4, A5, LOGO
    label     VARCHAR(20) NOT NULL,
    dimensi   VARCHAR(30) NOT NULL,              -- '21 × 30 cm'
    tambahan  INT         NOT NULL DEFAULT 0 CHECK (tambahan >= 0)
);

CREATE TABLE discount_tiers (
    id       SERIAL PRIMARY KEY,
    min_qty  INT NOT NULL UNIQUE CHECK (min_qty > 0),
    persen   NUMERIC(5,2) CHECK (persen IS NULL OR (persen >= 0 AND persen <= 100)),  -- NULL = Vendor Pabrik (nego)
    catatan  VARCHAR(255)
);

-- Pengaturan toko bentuk key-value (biaya_film, gratis_film_min_qty, minimal_order, ...)
CREATE TABLE store_settings (
    key         VARCHAR(50) PRIMARY KEY,
    value       VARCHAR(255) NOT NULL,
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE orders (
    id                 SERIAL PRIMARY KEY,
    kode               VARCHAR(20)  NOT NULL UNIQUE,        -- FKL-YYMMDD-XXXX
    user_id            INT          NOT NULL REFERENCES users(id),
    mode               order_mode   NOT NULL,
    status             order_status NOT NULL DEFAULT 'pending',
    catatan            TEXT,
    estimasi_total     INT          NOT NULL CHECK (estimasi_total >= 0),
    harga_final        INT          CHECK (harga_final IS NULL OR harga_final >= 0),
    catatan_nego       TEXT,
    -- snapshot alamat saat checkout (tidak berubah jika profil berubah)
    penerima_nama      VARCHAR(100) NOT NULL,
    penerima_telepon   VARCHAR(20)  NOT NULL,
    alamat             TEXT         NOT NULL,
    kota               VARCHAR(60)  NOT NULL,
    kode_pos           VARCHAR(10)  NOT NULL,
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_user   ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);

CREATE TABLE order_items (
    id                SERIAL PRIMARY KEY,
    order_id          INT        NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id        INT        NOT NULL REFERENCES products(id),
    fabric_id         INT        NOT NULL REFERENCES fabrics(id),
    technique_id      INT        NOT NULL REFERENCES print_techniques(id),
    print_size_kode   VARCHAR(10) NOT NULL REFERENCES print_sizes(kode),
    print_area        print_area NOT NULL,
    side              view_side  NOT NULL DEFAULT 'front',
    warna_kain        CHAR(7)    NOT NULL,                  -- #RRGGBB
    artwork_url       VARCHAR(255),
    artwork_transform JSONB      NOT NULL DEFAULT '{"x":0,"y":0,"scale":1}',
    unit_price        INT        NOT NULL CHECK (unit_price >= 0),
    quantity          INT        NOT NULL CHECK (quantity > 0),
    discount_percent  NUMERIC(5,2) NOT NULL DEFAULT 0,
    film_fee          INT        NOT NULL DEFAULT 0,
    subtotal          INT        NOT NULL CHECK (subtotal >= 0),
    price_snapshot    JSONB      NOT NULL                   -- semua komponen harga saat checkout (audit)
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

-- Jumlah per ukuran (normalisasi dari Record<SizeKey, number>)
CREATE TABLE order_item_sizes (
    order_item_id INT      NOT NULL REFERENCES order_items(id) ON DELETE CASCADE,
    size          size_key NOT NULL,
    qty           INT      NOT NULL CHECK (qty > 0),
    PRIMARY KEY (order_item_id, size)
);

CREATE TABLE order_status_history (
    id          SERIAL PRIMARY KEY,
    order_id    INT          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    status      order_status NOT NULL,
    catatan     TEXT,
    changed_by  INT          REFERENCES users(id),          -- NULL = sistem
    waktu       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_status_history_order ON order_status_history(order_id);

CREATE TABLE payment_proofs (
    id           SERIAL PRIMARY KEY,
    order_id     INT          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    file_url     VARCHAR(255) NOT NULL,
    file_name    VARCHAR(150) NOT NULL,
    mime         VARCHAR(50)  NOT NULL,
    status       proof_status NOT NULL DEFAULT 'menunggu',
    alasan       TEXT,                                       -- wajib diisi jika ditolak (dicek di API)
    uploaded_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    verified_by  INT          REFERENCES users(id),
    verified_at  TIMESTAMPTZ
);
CREATE INDEX idx_payment_order ON payment_proofs(order_id);

CREATE TABLE stock_logs (
    id          SERIAL PRIMARY KEY,
    product_id  INT         NOT NULL REFERENCES products(id),
    delta       INT         NOT NULL CHECK (delta <> 0),
    catatan     VARCHAR(255),
    order_id    INT         REFERENCES orders(id),
    user_id     INT         REFERENCES users(id),
    waktu       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE expenses (
    id          SERIAL PRIMARY KEY,
    tanggal     DATE         NOT NULL,
    deskripsi   VARCHAR(255) NOT NULL,
    jumlah      INT          NOT NULL CHECK (jumlah > 0),
    created_by  INT          REFERENCES users(id),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE portfolio_items (
    id            SERIAL PRIMARY KEY,
    judul         VARCHAR(120) NOT NULL,
    category_id   INT          NOT NULL REFERENCES product_categories(id),
    technique_id  INT          REFERENCES print_techniques(id),
    fabric_id     INT          REFERENCES fabrics(id),
    jumlah        INT          NOT NULL CHECK (jumlah > 0),
    warna         CHAR(7),
    gambar_url    VARCHAR(255),
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Rekap penjualan toko (untuk laporan owner)
CREATE OR REPLACE VIEW v_sales_recap AS
SELECT date_trunc('month', o.created_at)::date AS bulan,
       pc.kode AS kategori,
       COUNT(DISTINCT o.id)                    AS jumlah_pesanan,
       SUM(oi.quantity)                        AS jumlah_unit,
       SUM(oi.subtotal)                        AS omzet_estimasi
FROM orders o
JOIN order_items oi        ON oi.order_id = o.id
JOIN products p            ON p.id = oi.product_id
JOIN product_categories pc ON pc.id = p.category_id
WHERE o.status = 'selesai'
GROUP BY 1, 2;

-- Trigger 1: catat riwayat status otomatis + updated_at.
-- Backend menjalankan SET LOCAL app.user_id / app.status_note di transaksi yang sama sebelum UPDATE.
CREATE OR REPLACE FUNCTION trg_order_status_history() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO order_status_history(order_id, status, changed_by, catatan)
        VALUES (NEW.id, NEW.status,
                NULLIF(current_setting('app.user_id', true), '')::int,
                NULLIF(current_setting('app.status_note', true), ''));
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END $$;

-- AFTER INSERT (butuh NEW.id), BEFORE UPDATE (boleh ubah updated_at)
CREATE OR REPLACE FUNCTION trg_order_status_history_after() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO order_status_history(order_id, status, changed_by, catatan)
    VALUES (NEW.id, NEW.status, NULLIF(current_setting('app.user_id', true), '')::int, 'Pesanan dibuat');
    RETURN NULL;
END $$;

CREATE TRIGGER orders_status_insert AFTER INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_order_status_history_after();
CREATE TRIGGER orders_status_update BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_order_status_history();

-- Trigger 2: kurangi stok saat pesanan masuk 'diproses'; kembalikan jika dibatalkan setelahnya
CREATE OR REPLACE FUNCTION trg_order_stock() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_sign INT;
BEGIN
    IF NEW.status = 'diproses' AND OLD.status <> 'diproses' THEN
        v_sign := -1;
    ELSIF NEW.status = 'dibatalkan' AND OLD.status IN ('diproses', 'dikirim') THEN
        v_sign := 1;
    ELSE
        RETURN NEW;
    END IF;

    UPDATE products p
       SET stok = p.stok + v_sign * x.qty
      FROM (SELECT product_id, SUM(quantity) AS qty FROM order_items
             WHERE order_id = NEW.id GROUP BY product_id) x
     WHERE p.id = x.product_id;   -- CHECK (stok >= 0) menolak jika stok kurang

    INSERT INTO stock_logs(product_id, delta, catatan, order_id, user_id)
    SELECT product_id, v_sign * SUM(quantity),
           CASE WHEN v_sign < 0 THEN 'Dipakai pesanan ' ELSE 'Batal pesanan ' END || NEW.kode,
           NEW.id, NULLIF(current_setting('app.user_id', true), '')::int
      FROM order_items WHERE order_id = NEW.id GROUP BY product_id;
    RETURN NEW;
END $$;

CREATE TRIGGER orders_stock AFTER UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_order_stock();

-- Data awal website (dari src/mock/data.ts)
INSERT INTO product_categories(kode, nama) VALUES
 ('tshirt','Kaos'),('polo','Polo'),('kemeja','Kemeja'),('hoodie','Hoodie'),('outerwear','Jaket'),
 ('pants','Celana'),('headwear','Topi'),('totebag','Totebag'),('tumbler','Botol/Tumbler');

INSERT INTO print_sizes(kode, label, dimensi, tambahan) VALUES
 ('A3','A3','30 × 42 cm',10000),('A4','A4','21 × 30 cm',5000),('A5','A5','15 × 21 cm',2000),('LOGO','LOGO','10 × 10 cm',0);

INSERT INTO discount_tiers(min_qty, persen, catatan) VALUES
 (12,10,NULL),(50,20,NULL),(100,NULL,'Vendor Pabrik — hubungi kami untuk negosiasi harga.');

INSERT INTO store_settings(key, value) VALUES
 ('biaya_film','150000'),('gratis_film_min_qty','24'),('minimal_order','12');


-- #####################################################################
-- BAGIAN 2 — LAMPIRAN: MODUL AI "RADAR TREN PRODUK"
-- Fitur di panel admin. Berlaku untuk SEMUA kategori produk mitra
-- (kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, tumbler).
-- Atribut dan aspek ulasan per kategori disimpan sebagai DATA
-- (attribute_defs, aspect_defs), bukan kolom tetap, agar kategori baru
-- cukup ditambah barisnya tanpa mengubah skema.
-- #####################################################################

CREATE TYPE capability_type AS ENUM ('bahan', 'teknik_dekorasi', 'aksesori', 'mesin');
CREATE TYPE attribute_source AS ENUM ('vision', 'teks', 'manual');
CREATE TYPE price_class     AS ENUM ('ekonomis', 'menengah', 'premium');
CREATE TYPE sentiment_label AS ENUM ('positif', 'negatif', 'netral', 'ambigu');
CREATE TYPE pipeline_mode   AS ENUM ('full', 'watchlist', 'import', 'trends');
CREATE TYPE run_status      AS ENUM ('berjalan', 'sukses', 'gagal', 'sebagian');
CREATE TYPE confidence_lvl  AS ENUM ('data_belum_cukup', 'sedang', 'tinggi');
CREATE TYPE matrix_status   AS ENUM ('rekomendasi_utama', 'warning_celah_perbaikan', 'niche_potensial', 'hindari', 'pantau');
CREATE TYPE rec_path        AS ENUM ('siap_produksi', 'peluang_pasar');
CREATE TYPE warning_level   AS ENUM ('tinggi', 'sedang');
CREATE TYPE chat_role       AS ENUM ('user', 'assistant');

-- Atribut desain yang diekstrak per kategori (mis. kaos: model_potongan, bahan, gramasi, ...)
CREATE TABLE attribute_defs (
    id               SERIAL PRIMARY KEY,
    category_id      INT              NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
    kode             VARCHAR(30)      NOT NULL,
    label            VARCHAR(60)      NOT NULL,
    sumber           attribute_source NOT NULL,          -- vision = dari foto, teks = dari judul/deskripsi
    capability_tipe  capability_type,                     -- diisi jika atribut ini dicek ke kapasitas mitra
    nilai_contoh     TEXT[]           NOT NULL DEFAULT '{}',
    UNIQUE (category_id, kode)
);

-- Aspek fisik yang dinilai dari ulasan per kategori (mis. tumbler: kebocoran, daya_tahan_suhu, ...)
CREATE TABLE aspect_defs (
    id           SERIAL PRIMARY KEY,
    category_id  INT         NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
    kode         VARCHAR(30) NOT NULL,
    label        VARCHAR(60) NOT NULL,
    UNIQUE (category_id, kode)
);

-- Kapasitas tambahan mitra. Bahan & teknik yang dijual di katalog (fabrics/print_techniques aktif
-- per kategori) otomatis dianggap tersedia; tabel ini untuk aksesori, mesin, dan pengecualian.
CREATE TABLE production_capabilities (
    id            SERIAL PRIMARY KEY,
    category_id   INT             REFERENCES product_categories(id) ON DELETE CASCADE,  -- NULL = semua kategori
    tipe          capability_type NOT NULL,
    nama          VARCHAR(80)     NOT NULL,
    tersedia      BOOLEAN         NOT NULL DEFAULT TRUE,
    fabric_id     INT             REFERENCES fabrics(id),
    technique_id  INT             REFERENCES print_techniques(id),
    catatan       VARCHAR(255),
    updated_at    TIMESTAMPTZ     NOT NULL DEFAULT now(),
    UNIQUE (category_id, tipe, nama)
);

CREATE TABLE market_sources (
    id     SERIAL PRIMARY KEY,
    kode   VARCHAR(30)  NOT NULL UNIQUE,     -- tokopedia, shopee, lazada, mitra, prdect_id, simulasi
    nama   VARCHAR(80)  NOT NULL,
    jenis  VARCHAR(30)  NOT NULL             -- marketplace | internal | dataset_publik | simulasi
);

CREATE TABLE market_products (
    id                 SERIAL PRIMARY KEY,
    source_id          INT          NOT NULL REFERENCES market_sources(id),
    category_id        INT          NOT NULL REFERENCES product_categories(id),
    external_ref       VARCHAR(50)  NOT NULL,          -- ID buatan tim, bukan ID toko
    url                VARCHAR(500),
    judul              VARCHAR(255) NOT NULL,
    deskripsi          TEXT,
    sub_jenis          VARCHAR(40),                     -- mis. kaos: oversize; topi: dad_hat; tumbler: botol_olahraga
    harga              INT          NOT NULL CHECK (harga > 0),
    kelas_harga        price_class,                     -- diisi pipeline (persentil P33/P66 per kategori)
    terjual_total      INT          NOT NULL DEFAULT 0 CHECK (terjual_total >= 0),
    terjual_perkiraan  BOOLEAN      NOT NULL DEFAULT FALSE,  -- TRUE jika dari "1rb+ terjual"
    rating_avg         NUMERIC(2,1) CHECK (rating_avg BETWEEN 0 AND 5),
    jumlah_ulasan      INT          NOT NULL DEFAULT 0,
    tanggal_tayang     DATE,
    image_url          VARCHAR(500),
    is_watchlist       BOOLEAN      NOT NULL DEFAULT FALSE,
    first_seen_at      TIMESTAMPTZ  NOT NULL DEFAULT now(),
    last_seen_at       TIMESTAMPTZ  NOT NULL DEFAULT now(),
    UNIQUE (source_id, external_ref)
);
CREATE INDEX idx_market_products_cat_class ON market_products(category_id, kelas_harga);

CREATE TABLE pipeline_runs (
    id              SERIAL PRIMARY KEY,
    mode            pipeline_mode NOT NULL,
    category_id     INT           REFERENCES product_categories(id),  -- NULL = semua kategori
    status          run_status    NOT NULL DEFAULT 'berjalan',
    triggered_by    INT           REFERENCES users(id),               -- NULL = terjadwal/CLI
    started_at      TIMESTAMPTZ   NOT NULL DEFAULT now(),
    finished_at     TIMESTAMPTZ,
    jumlah_produk   INT           NOT NULL DEFAULT 0,
    jumlah_ulasan   INT           NOT NULL DEFAULT 0,
    api_calls       INT           NOT NULL DEFAULT 0,
    model_version   VARCHAR(60),
    error_log       TEXT
);

-- Riwayat harga/terjual/rating (watchlist mingguan + batch bulanan)
CREATE TABLE market_snapshots (
    id                 SERIAL PRIMARY KEY,
    market_product_id  INT          NOT NULL REFERENCES market_products(id) ON DELETE CASCADE,
    run_id             INT          REFERENCES pipeline_runs(id) ON DELETE SET NULL,
    captured_at        TIMESTAMPTZ  NOT NULL DEFAULT now(),
    harga              INT          NOT NULL,
    terjual_total      INT          NOT NULL,
    rating_avg         NUMERIC(2,1),
    jumlah_ulasan      INT,
    UNIQUE (market_product_id, captured_at)
);

-- Ulasan TERANONIMKAN (tidak ada kolom nama/username/foto profil)
CREATE TABLE market_reviews (
    id                    SERIAL PRIMARY KEY,
    market_product_id     INT        NOT NULL REFERENCES market_products(id) ON DELETE CASCADE,
    rating                SMALLINT   NOT NULL CHECK (rating BETWEEN 1 AND 5),
    teks                  TEXT       NOT NULL,
    text_hash             CHAR(64)   NOT NULL,           -- sha256 teks ter-normalisasi
    tanggal_ulasan        DATE,
    ada_foto_pembeli      BOOLEAN    NOT NULL DEFAULT FALSE,
    is_meaningful         BOOLEAN,                        -- NULL = belum diproses
    is_duplicate_suspect  BOOLEAN    NOT NULL DEFAULT FALSE,
    is_sarcasm_suspect    BOOLEAN    NOT NULL DEFAULT FALSE,
    processed_at          TIMESTAMPTZ,
    UNIQUE (market_product_id, text_hash)
);
CREATE INDEX idx_reviews_product ON market_reviews(market_product_id);

-- Nilai atribut hasil AI per produk pasar (bentuk baris, satu baris per atribut)
CREATE TABLE market_product_attributes (
    market_product_id  INT              NOT NULL REFERENCES market_products(id) ON DELETE CASCADE,
    attribute_def_id   INT              NOT NULL REFERENCES attribute_defs(id),
    nilai              VARCHAR(80)      NOT NULL,
    sumber             attribute_source NOT NULL,
    confidence         NUMERIC(3,2)     CHECK (confidence BETWEEN 0 AND 1),
    model_version      VARCHAR(60)      NOT NULL,
    extracted_at       TIMESTAMPTZ      NOT NULL DEFAULT now(),
    verified_by_human  BOOLEAN          NOT NULL DEFAULT FALSE,
    PRIMARY KEY (market_product_id, attribute_def_id)
);

-- Hasil ABSA: satu ulasan bisa punya banyak aspek
CREATE TABLE review_aspects (
    id             SERIAL PRIMARY KEY,
    review_id      INT             NOT NULL REFERENCES market_reviews(id) ON DELETE CASCADE,
    aspect_def_id  INT             NOT NULL REFERENCES aspect_defs(id),
    sentimen       sentiment_label NOT NULL,
    bukti          VARCHAR(255),
    model_version  VARCHAR(60)     NOT NULL,
    labeled_at     TIMESTAMPTZ     NOT NULL DEFAULT now(),
    UNIQUE (review_id, aspect_def_id, model_version)
);
CREATE INDEX idx_review_aspects_aspek ON review_aspects(aspect_def_id, sentimen);

-- Label manusia untuk validasi (human-in-the-loop)
CREATE TABLE human_labels (
    id             SERIAL PRIMARY KEY,
    review_id      INT             NOT NULL REFERENCES market_reviews(id) ON DELETE CASCADE,
    annotator_id   INT             NOT NULL REFERENCES users(id),
    aspect_def_id  INT             NOT NULL REFERENCES aspect_defs(id),
    sentimen       sentiment_label NOT NULL,
    created_at     TIMESTAMPTZ     NOT NULL DEFAULT now(),
    UNIQUE (review_id, annotator_id, aspect_def_id)
);

-- Statistik agregat per kategori × kelas harga × nilai atribut (dihitung ulang tiap batch)
CREATE TABLE spec_aggregates (
    id                      SERIAL PRIMARY KEY,
    run_id                  INT            NOT NULL REFERENCES pipeline_runs(id) ON DELETE CASCADE,
    category_id             INT            NOT NULL REFERENCES product_categories(id),
    kelas_harga             price_class    NOT NULL,
    attribute_def_id        INT            REFERENCES attribute_defs(id),   -- NULL = kombinasi
    nilai                   VARCHAR(160)   NOT NULL,      -- 'oversize' atau 'oversize|cotton combed 24s|plastisol'
    jumlah_produk           INT            NOT NULL,
    rata2_jual_bulanan      NUMERIC(10,2)  NOT NULL,
    skor_permintaan         NUMERIC(6,3)   NOT NULL,
    ulasan_bermakna         INT            NOT NULL,
    aspek_terburuk_id       INT            REFERENCES aspect_defs(id),
    rasio_keluhan           NUMERIC(5,2),
    wilson_lower            NUMERIC(5,2),
    keyakinan               confidence_lvl NOT NULL,
    polarisasi              BOOLEAN        NOT NULL DEFAULT FALSE,
    status_matriks          matrix_status  NOT NULL,
    detail_aspek            JSONB          NOT NULL DEFAULT '{}',
    UNIQUE (run_id, category_id, kelas_harga, attribute_def_id, nilai)
);

CREATE TABLE recommendation_requests (
    id                   SERIAL PRIMARY KEY,
    requested_by         INT          NOT NULL REFERENCES users(id),
    category_id          INT          NOT NULL REFERENCES product_categories(id),
    aggregate_run_id     INT          REFERENCES pipeline_runs(id),
    harga_min            INT          NOT NULL CHECK (harga_min > 0),
    harga_max            INT          NOT NULL,
    target_pasar         VARCHAR(255) NOT NULL,
    sub_jenis            VARCHAR(40)[] NOT NULL DEFAULT '{}',
    kelas_harga          price_class,
    capability_snapshot  JSONB        NOT NULL,
    llm_used             BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CHECK (harga_max >= harga_min)
);

CREATE TABLE recommendations (
    id                     SERIAL PRIMARY KEY,
    request_id             INT            NOT NULL REFERENCES recommendation_requests(id) ON DELETE CASCADE,
    jalur                  rec_path       NOT NULL,
    peringkat              SMALLINT       NOT NULL CHECK (peringkat BETWEEN 1 AND 10),
    status_matriks         matrix_status  NOT NULL,
    keyakinan              confidence_lvl NOT NULL,
    spesifikasi            JSONB          NOT NULL,      -- {kode_atribut: nilai} sesuai attribute_defs kategori
    skor_permintaan        NUMERIC(6,3)   NOT NULL,
    rasio_keluhan          NUMERIC(5,2),
    wilson_lower           NUMERIC(5,2),
    narasi                 TEXT           NOT NULL,
    poin_disukai           TEXT[]         NOT NULL DEFAULT '{}',
    kekurangan_kapasitas   TEXT[]         NOT NULL DEFAULT '{}',
    estimasi_hpp           INT,
    prompt_visual          TEXT,
    feedback_skor          SMALLINT CHECK (feedback_skor BETWEEN 1 AND 5),
    feedback_komentar      TEXT,
    UNIQUE (request_id, jalur, peringkat)
);

CREATE TABLE recommendation_warnings (
    id                 SERIAL PRIMARY KEY,
    recommendation_id  INT           NOT NULL REFERENCES recommendations(id) ON DELETE CASCADE,
    aspect_def_id      INT           NOT NULL REFERENCES aspect_defs(id),
    level              warning_level NOT NULL,
    persen_keluhan     NUMERIC(5,2)  NOT NULL,
    jumlah_ulasan      INT           NOT NULL,
    risiko_qc          BOOLEAN       NOT NULL DEFAULT FALSE,
    pesan              TEXT          NOT NULL,
    saran              TEXT          NOT NULL
);

CREATE TABLE recommendation_evidence (
    recommendation_id  INT NOT NULL REFERENCES recommendations(id) ON DELETE CASCADE,
    market_product_id  INT NOT NULL REFERENCES market_products(id),
    atribut_cocok      SMALLINT NOT NULL CHECK (atribut_cocok >= 1),
    PRIMARY KEY (recommendation_id, market_product_id)
);

CREATE TABLE chat_messages (
    id          SERIAL PRIMARY KEY,
    request_id  INT         NOT NULL REFERENCES recommendation_requests(id) ON DELETE CASCADE,
    role        chat_role   NOT NULL,
    konten      TEXT        NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE trend_points (
    keyword      VARCHAR(60) NOT NULL,
    geo          VARCHAR(10) NOT NULL DEFAULT 'ID',
    tanggal      DATE        NOT NULL,
    category_id  INT         REFERENCES product_categories(id),
    nilai        SMALLINT    NOT NULL CHECK (nilai BETWEEN 0 AND 100),
    PRIMARY KEY (keyword, geo, tanggal)
);

CREATE TABLE ai_settings (
    key         VARCHAR(50) PRIMARY KEY,
    value       VARCHAR(100) NOT NULL,
    keterangan  VARCHAR(255)
);

-- Wilson score lower bound (PERSEN). neg = ulasan negatif, n = ulasan bermakna.
CREATE OR REPLACE FUNCTION wilson_lower(neg INT, n INT, z NUMERIC DEFAULT 1.96)
RETURNS NUMERIC LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN n IS NULL OR n = 0 THEN NULL ELSE
        round(100 * (
            (neg::numeric / n + z*z / (2*n)
             - z * sqrt((neg::numeric / n) * (1 - neg::numeric / n) / n + z*z / (4.0*n*n)))
            / (1 + z*z / n)
        ), 2)
    END
$$;

-- Estimasi penjualan bulanan per produk pasar (2 snapshot terakhir; jika tidak ada, dari umur tayang)
CREATE OR REPLACE VIEW v_product_monthly_sales AS
WITH s AS (
    SELECT market_product_id, captured_at, terjual_total,
           ROW_NUMBER() OVER (PARTITION BY market_product_id ORDER BY captured_at DESC) AS rn
    FROM market_snapshots
)
SELECT mp.id AS market_product_id, mp.category_id, mp.kelas_harga,
       CASE
         WHEN s1.captured_at IS NOT NULL AND s2.captured_at IS NOT NULL
              AND s1.captured_at > s2.captured_at
           THEN round((s1.terjual_total - s2.terjual_total)
                      / GREATEST(EXTRACT(EPOCH FROM s1.captured_at - s2.captured_at) / 86400, 1) * 30, 2)
         ELSE round(mp.terjual_total::numeric
                    / GREATEST(COALESCE((CURRENT_DATE - mp.tanggal_tayang) / 30.0, 12), 1), 2)
       END AS jual_bulanan,
       (s2.captured_at IS NULL) AS estimasi_kasar
FROM market_products mp
LEFT JOIN s s1 ON s1.market_product_id = mp.id AND s1.rn = 1
LEFT JOIN s s2 ON s2.market_product_id = mp.id AND s2.rn = 2;

-- Rasio keluhan per produk per aspek (ulasan bermakna, non-duplikat)
CREATE OR REPLACE VIEW v_aspect_complaints AS
SELECT r.market_product_id, ad.category_id, ra.aspect_def_id, ad.kode AS aspek,
       COUNT(*) FILTER (WHERE ra.sentimen = 'negatif')                        AS neg,
       COUNT(*) FILTER (WHERE ra.sentimen = 'positif')                        AS pos,
       COUNT(*) FILTER (WHERE ra.sentimen IN ('positif','negatif','netral'))  AS n,
       wilson_lower(COUNT(*) FILTER (WHERE ra.sentimen = 'negatif')::int,
                    COUNT(*) FILTER (WHERE ra.sentimen IN ('positif','negatif','netral'))::int) AS wilson_lower_persen
FROM review_aspects ra
JOIN aspect_defs ad    ON ad.id = ra.aspect_def_id
JOIN market_reviews r  ON r.id = ra.review_id
WHERE r.is_meaningful IS TRUE AND r.is_duplicate_suspect IS FALSE
GROUP BY r.market_product_id, ad.category_id, ra.aspect_def_id, ad.kode;

-- Kapasitas efektif mitra per kategori: katalog aktif + production_capabilities
CREATE OR REPLACE VIEW v_capabilities AS
SELECT fc.category_id, 'bahan'::capability_type AS tipe, f.nama, f.aktif AS tersedia, 'katalog' AS asal
FROM fabrics f JOIN fabric_categories fc ON fc.fabric_id = f.id
UNION ALL
SELECT tc.category_id, 'teknik_dekorasi', t.nama, t.aktif, 'katalog'
FROM print_techniques t JOIN technique_categories tc ON tc.technique_id = t.id
UNION ALL
SELECT pc.category_id, pc.tipe, pc.nama, pc.tersedia, 'kapasitas'
FROM production_capabilities pc;

-- Data awal modul AI
INSERT INTO market_sources(kode, nama, jenis) VALUES
 ('tokopedia','Tokopedia','marketplace'),('shopee','Shopee','marketplace'),('lazada','Lazada','marketplace'),
 ('mitra','Data internal mitra','internal'),('prdect_id','PRDECT-ID (Mendeley, CC BY 4.0)','dataset_publik'),
 ('simulasi','Data simulasi (berlabel)','simulasi');

INSERT INTO attribute_defs(category_id, kode, label, sumber, capability_tipe, nilai_contoh)
SELECT pc.id, v.kode, v.label, v.sumber, v.cap, v.contoh
FROM (VALUES
  ('tshirt','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['regular','oversize','boxy','crop']::text[]),
  ('polo','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['regular','slim','oversize']::text[]),
  ('kemeja','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['pdh','casual','flanel','oversize']::text[]),
  ('hoodie','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['pullover','zipper','oversize','crop']::text[]),
  ('outerwear','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['coach','varsity','bomber','windbreaker']::text[]),
  ('pants','model_potongan','Model/potongan','vision'::attribute_source,NULL::capability_type,ARRAY['cargo','chino','jogger','wide_leg']::text[]),
  ('tshirt','panjang_lengan','Panjang lengan','vision'::attribute_source,NULL::capability_type,ARRAY['pendek','panjang','3/4']::text[]),
  ('polo','panjang_lengan','Panjang lengan','vision'::attribute_source,NULL::capability_type,ARRAY['pendek','panjang','3/4']::text[]),
  ('kemeja','panjang_lengan','Panjang lengan','vision'::attribute_source,NULL::capability_type,ARRAY['pendek','panjang','3/4']::text[]),
  ('hoodie','panjang_lengan','Panjang lengan','vision'::attribute_source,NULL::capability_type,ARRAY['pendek','panjang','3/4']::text[]),
  ('outerwear','panjang_lengan','Panjang lengan','vision'::attribute_source,NULL::capability_type,ARRAY['pendek','panjang','3/4']::text[]),
  ('tshirt','gramasi','Gramasi/ketebalan','teks'::attribute_source,NULL::capability_type,ARRAY['24s','30s','16s','280gsm','330gsm']::text[]),
  ('hoodie','gramasi','Gramasi/ketebalan','teks'::attribute_source,NULL::capability_type,ARRAY['24s','30s','16s','280gsm','330gsm']::text[]),
  ('headwear','model_potongan','Model topi','vision'::attribute_source,NULL::capability_type,ARRAY['baseball','dad_hat','trucker','snapback','bucket']::text[]),
  ('headwear','jumlah_panel','Jumlah panel','vision'::attribute_source,NULL::capability_type,ARRAY['5','6']::text[]),
  ('headwear','pengait','Pengait belakang','teks'::attribute_source,'aksesori'::capability_type,ARRAY['ring_besi','velcro','gesper_plastik','snapback']::text[]),
  ('totebag','model_potongan','Model tas','vision'::attribute_source,NULL::capability_type,ARRAY['polos','resleting','kantong_dalam','gusset']::text[]),
  ('totebag','ukuran_tas','Ukuran tas','teks'::attribute_source,NULL::capability_type,ARRAY['30x35','35x40','40x45']::text[]),
  ('totebag','penutup','Penutup','teks'::attribute_source,'aksesori'::capability_type,ARRAY['tanpa','resleting','kancing_magnet']::text[]),
  ('tumbler','model_potongan','Model tumbler','vision'::attribute_source,NULL::capability_type,ARRAY['tutup_flip','sedotan','botol_olahraga','travel_mug']::text[]),
  ('tumbler','kapasitas_ml','Kapasitas (ml)','teks'::attribute_source,NULL::capability_type,ARRAY['350','500','750','1000']::text[]),
  ('tumbler','finishing','Finishing','teks'::attribute_source,NULL::capability_type,ARRAY['doff','glossy','powder_coat']::text[]),
  ('tumbler','tipe_tutup','Tipe tutup','teks'::attribute_source,'aksesori'::capability_type,ARRAY['ulir','flip','sedotan']::text[]),
  ('tshirt','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('polo','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('kemeja','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('hoodie','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('outerwear','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('pants','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('headwear','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('totebag','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('tumbler','bahan','Bahan/material','teks'::attribute_source,'bahan'::capability_type,'{}'::text[]),
  ('tshirt','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('polo','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('kemeja','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('hoodie','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('outerwear','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('pants','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('headwear','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('totebag','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('tumbler','warna_dasar','Warna dasar','vision'::attribute_source,NULL::capability_type,ARRAY['hitam','putih','navy','krem','abu']::text[]),
  ('tshirt','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('polo','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('kemeja','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('hoodie','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('outerwear','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('pants','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('headwear','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('totebag','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('tumbler','teknik_dekorasi','Teknik sablon/bordir/cetak','teks'::attribute_source,'teknik_dekorasi'::capability_type,ARRAY['plastisol','dtf','bordir','uv_print','laser']::text[]),
  ('tshirt','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('polo','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('kemeja','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('hoodie','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('outerwear','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('pants','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('headwear','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('totebag','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('tumbler','posisi_desain','Posisi desain','vision'::attribute_source,NULL::capability_type,ARRAY['depan_tengah','dada_kiri','punggung','lengan','keliling']::text[]),
  ('tshirt','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('polo','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('kemeja','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('hoodie','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('outerwear','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('pants','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('headwear','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('totebag','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[]),
  ('tumbler','ukuran_desain','Ukuran desain','vision'::attribute_source,NULL::capability_type,ARRAY['kecil','sedang','besar']::text[])
) AS v(cat, kode, label, sumber, cap, contoh)
JOIN product_categories pc ON pc.kode = v.cat;

INSERT INTO aspect_defs(category_id, kode, label)
SELECT pc.id, v.kode, v.label
FROM (VALUES
  ('tshirt','bahan','Bahan & kenyamanan'),
  ('tshirt','ukuran_fit','Ukuran & fit'),
  ('tshirt','jahitan','Jahitan'),
  ('tshirt','hasil_dekorasi','Hasil sablon/bordir'),
  ('tshirt','warna','Warna (luntur/beda)'),
  ('polo','bahan','Bahan & kenyamanan'),
  ('polo','ukuran_fit','Ukuran & fit'),
  ('polo','jahitan','Jahitan'),
  ('polo','hasil_dekorasi','Hasil sablon/bordir'),
  ('polo','warna','Warna (luntur/beda)'),
  ('kemeja','bahan','Bahan & kenyamanan'),
  ('kemeja','ukuran_fit','Ukuran & fit'),
  ('kemeja','jahitan','Jahitan'),
  ('kemeja','hasil_dekorasi','Hasil sablon/bordir'),
  ('kemeja','warna','Warna (luntur/beda)'),
  ('hoodie','bahan','Bahan & kenyamanan'),
  ('hoodie','ukuran_fit','Ukuran & fit'),
  ('hoodie','jahitan','Jahitan'),
  ('hoodie','hasil_dekorasi','Hasil sablon/bordir'),
  ('hoodie','warna','Warna (luntur/beda)'),
  ('outerwear','bahan','Bahan & kenyamanan'),
  ('outerwear','ukuran_fit','Ukuran & fit'),
  ('outerwear','jahitan','Jahitan'),
  ('outerwear','hasil_dekorasi','Hasil sablon/bordir'),
  ('outerwear','warna','Warna (luntur/beda)'),
  ('pants','bahan','Bahan & kenyamanan'),
  ('pants','ukuran_fit','Ukuran & fit'),
  ('pants','jahitan','Jahitan'),
  ('pants','hasil_dekorasi','Hasil sablon/bordir'),
  ('pants','warna','Warna (luntur/beda)'),
  ('headwear','bahan','Bahan & kenyamanan'),
  ('headwear','ukuran_fit','Ukuran & fit'),
  ('headwear','jahitan','Jahitan'),
  ('headwear','hasil_dekorasi','Hasil bordir/sablon'),
  ('headwear','warna','Warna'),
  ('headwear','bentuk','Bentuk (kaku/penyok)'),
  ('totebag','bahan','Bahan & ketebalan'),
  ('totebag','jahitan_kekuatan','Jahitan & kekuatan beban'),
  ('totebag','hasil_dekorasi','Hasil sablon'),
  ('totebag','ukuran','Ukuran'),
  ('totebag','warna','Warna'),
  ('tumbler','kebocoran','Kebocoran'),
  ('tumbler','daya_tahan_suhu','Daya tahan suhu'),
  ('tumbler','hasil_dekorasi','Hasil cetak/grafir'),
  ('tumbler','material_finishing','Material & finishing'),
  ('tumbler','ukuran_kapasitas','Ukuran & kapasitas')
) AS v(cat, kode, label)
JOIN product_categories pc ON pc.kode = v.cat;

INSERT INTO production_capabilities(category_id, tipe, nama, tersedia)
SELECT pc.id, v.tipe::capability_type, v.nama, v.tersedia
FROM (VALUES
  (NULL,'mesin','Meja sablon manual',TRUE),
  (NULL,'mesin','Mesin press DTF',TRUE),
  (NULL,'mesin','Mesin bordir 1 kepala',TRUE),
  ('headwear','mesin','Mesin bordir 3D (puff)',FALSE),
  ('headwear','aksesori','Ring besi',TRUE),
  ('headwear','aksesori','Velcro',TRUE),
  ('headwear','aksesori','Snapback',FALSE),
  ('headwear','bahan','Corduroy',FALSE),
  ('tshirt','bahan','Heavyweight Cotton 20s',FALSE),
  ('totebag','aksesori','Resleting YKK',FALSE),
  ('tumbler','mesin','UV printer',TRUE),
  ('tumbler','mesin','Laser fiber',FALSE),
  ('tumbler','aksesori','Tutup sedotan',FALSE)
) AS v(cat, tipe, nama, tersedia)
LEFT JOIN product_categories pc ON pc.kode = v.cat;

INSERT INTO ai_settings(key, value, keterangan) VALUES
 ('z_wilson','1.96','Nilai z untuk Wilson score (95%)'),
 ('min_ulasan_sedang','15','Batas bawah ulasan bermakna untuk keyakinan sedang'),
 ('min_ulasan_tinggi','50','Batas bawah ulasan bermakna untuk keyakinan tinggi'),
 ('keluhan_rendah','10','Persen: di bawah ini = keluhan rendah'),
 ('keluhan_tinggi','15','Persen: di atas ini = keluhan tinggi'),
 ('permintaan_tinggi','1.0','Skor permintaan relatif minimal untuk kategori tinggi'),
 ('polarisasi_min','35','Persen minimal positif DAN negatif untuk flag Risiko QC'),
 ('min_produk_bukti','3','Minimal produk pasar berbeda per rekomendasi'),
 ('min_produk_per_kategori','25','Minimal produk pasar per kategori sebelum rekomendasi diaktifkan'),
 ('watchlist_max_umur_hari','60','Produk baru yang dipantau mingguan');

COMMIT;
