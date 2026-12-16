-- =====================================================================
-- FAKELAB — Skema PostgreSQL 16 (29 tabel)
-- BAGIAN 1: Inti website (16 tabel)
-- BAGIAN 2: Modul Pembayaran Internal (5 tabel)
-- BAGIAN 3: Modul Stok Bahan + BOM (8 tabel)
-- BAGIAN 4: Fungsi, trigger, view
-- BAGIAN 5: Data awal
-- Versi 2.1 — 16 Desember 2026 (QRIS dinamis per tagihan). Pemilik: Anggota C. Kamus data: tab 04 ERD.
-- Jalankan di database kosong: psql -U postgres -d fakelab -f schema.sql
-- =====================================================================
BEGIN;

-- #####################################################################
-- BAGIAN 1 — INTI WEBSITE
-- #####################################################################
CREATE TYPE user_role    AS ENUM ('customer', 'admin', 'owner');
CREATE TYPE order_mode   AS ENUM ('langsung_bayar', 'mau_nawar');
CREATE TYPE order_status AS ENUM ('pending', 'perlu_klarifikasi', 'menunggu_pembayaran', 'menunggu_verifikasi',
                                  'diproses', 'dikirim', 'selesai', 'dibatalkan');
CREATE TYPE view_side    AS ENUM ('front', 'back');
CREATE TYPE print_area   AS ENUM ('front_chest', 'left_chest', 'back_a3', 'left_sleeve',
                                  'cap_front', 'cap_side', 'cap_back', 'bag_front', 'bag_back', 'wrap', 'one_side');
CREATE TYPE size_key     AS ENUM ('S', 'M', 'L', 'XL', '2XL', '3XL', 'ALL');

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
    kode  VARCHAR(20) NOT NULL UNIQUE,
    nama  VARCHAR(50) NOT NULL
);

-- products.stok dan stok_minimum dihapus: stok kini per bahan (tabel materials)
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
    aktif                   BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at              TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE fabrics (
    id         SERIAL PRIMARY KEY,
    nama       VARCHAR(80) NOT NULL UNIQUE,
    tambahan   INT         NOT NULL DEFAULT 0,
    deskripsi  TEXT,
    aktif      BOOLEAN     NOT NULL DEFAULT TRUE
);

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
    kode      VARCHAR(10) PRIMARY KEY,
    label     VARCHAR(20) NOT NULL,
    dimensi   VARCHAR(30) NOT NULL,
    tambahan  INT         NOT NULL DEFAULT 0 CHECK (tambahan >= 0)
);

CREATE TABLE discount_tiers (
    id       SERIAL PRIMARY KEY,
    min_qty  INT NOT NULL UNIQUE CHECK (min_qty > 0),
    persen   NUMERIC(5,2) CHECK (persen IS NULL OR (persen >= 0 AND persen <= 100)),
    catatan  VARCHAR(255)
);

CREATE TABLE store_settings (
    key         VARCHAR(50)  PRIMARY KEY,
    value       VARCHAR(255) NOT NULL,
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE orders (
    id                 SERIAL PRIMARY KEY,
    kode               VARCHAR(20)  NOT NULL UNIQUE,
    user_id            INT          NOT NULL REFERENCES users(id),
    mode               order_mode   NOT NULL,
    status             order_status NOT NULL DEFAULT 'pending',
    catatan            TEXT,
    estimasi_total     INT          NOT NULL CHECK (estimasi_total >= 0),
    harga_final        INT          CHECK (harga_final IS NULL OR harga_final >= 0),
    catatan_nego       TEXT,
    penerima_nama      VARCHAR(100) NOT NULL,
    penerima_telepon   VARCHAR(20)  NOT NULL,
    alamat             TEXT         NOT NULL,
    kota               VARCHAR(60)  NOT NULL,
    kode_pos           VARCHAR(10)  NOT NULL,
    bahan_khusus       BOOLEAN      NOT NULL DEFAULT FALSE,   -- TRUE = dilewati modul stok
    created_at         TIMESTAMPTZ  NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_orders_user   ON orders(user_id);
CREATE INDEX idx_orders_status ON orders(status);

CREATE TABLE order_items (
    id                SERIAL PRIMARY KEY,
    order_id          INT          NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id        INT          NOT NULL REFERENCES products(id),
    fabric_id         INT          NOT NULL REFERENCES fabrics(id),
    technique_id      INT          NOT NULL REFERENCES print_techniques(id),
    print_size_kode   VARCHAR(10)  NOT NULL REFERENCES print_sizes(kode),
    print_area        print_area   NOT NULL,
    side              view_side    NOT NULL DEFAULT 'front',
    warna_kain        CHAR(7)      NOT NULL,
    artwork_url       VARCHAR(255),
    artwork_transform JSONB        NOT NULL DEFAULT '{"x":0,"y":0,"scale":1}',
    unit_price        INT          NOT NULL CHECK (unit_price >= 0),
    quantity          INT          NOT NULL CHECK (quantity > 0),
    discount_percent  NUMERIC(5,2) NOT NULL DEFAULT 0,
    film_fee          INT          NOT NULL DEFAULT 0,
    subtotal          INT          NOT NULL CHECK (subtotal >= 0),
    price_snapshot    JSONB        NOT NULL
);
CREATE INDEX idx_order_items_order ON order_items(order_id);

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
    changed_by  INT          REFERENCES users(id),
    waktu       TIMESTAMPTZ  NOT NULL DEFAULT now()
);
CREATE INDEX idx_status_history_order ON order_status_history(order_id);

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
-- expenses dibuat di Bagian 3 (butuh FK ke material_purchases)

-- #####################################################################
-- BAGIAN 2 — MODUL PEMBAYARAN INTERNAL
-- #####################################################################
CREATE TYPE payment_method AS ENUM ('bank', 'qris', 'ewallet');
CREATE TYPE invoice_stage  AS ENUM ('penuh', 'dp', 'pelunasan');
CREATE TYPE invoice_status AS ENUM ('terbuka', 'lunas', 'kedaluwarsa', 'batal');
CREATE TYPE payment_status AS ENUM ('menunggu', 'diterima', 'ditolak');

CREATE TABLE payment_accounts (
    id          SERIAL PRIMARY KEY,
    metode      payment_method NOT NULL,
    nama        VARCHAR(60)    NOT NULL,
    nomor       VARCHAR(40),
    atas_nama   VARCHAR(100),
    gambar_url  VARCHAR(255),
    qris_payload VARCHAR(512),                -- teks QRIS statis mitra (isi gambar QR), dasar QR dinamis
    aktif       BOOLEAN        NOT NULL DEFAULT TRUE,
    urutan      INT            NOT NULL DEFAULT 0,
    CHECK (metode = 'qris' OR nomor IS NOT NULL),
    CHECK (metode <> 'qris' OR gambar_url IS NOT NULL OR qris_payload IS NOT NULL),
    CHECK (qris_payload IS NULL OR (metode = 'qris' AND qris_payload LIKE '000201%'))
);

CREATE TABLE invoice_counters (
    periode         CHAR(4) PRIMARY KEY,                       -- YYMM
    nomor_terakhir  INT     NOT NULL DEFAULT 0 CHECK (nomor_terakhir >= 0)
);

CREATE TABLE invoices (
    id               SERIAL PRIMARY KEY,
    no               VARCHAR(20)    NOT NULL UNIQUE,
    order_id         INT            NOT NULL REFERENCES orders(id),
    tahap            invoice_stage  NOT NULL,
    nominal_dasar    INT            NOT NULL CHECK (nominal_dasar > 0),
    kode_unik        INT            NOT NULL DEFAULT 0 CHECK (kode_unik BETWEEN 0 AND 499),
    nominal_tagihan  INT            GENERATED ALWAYS AS (nominal_dasar - kode_unik) STORED,
    status           invoice_status NOT NULL DEFAULT 'terbuka',
    jatuh_tempo      TIMESTAMPTZ    NOT NULL,
    diperpanjang     INT            NOT NULL DEFAULT 0 CHECK (diperpanjang BETWEEN 0 AND 3),
    lunas_pada       TIMESTAMPTZ,
    dibuat_pada      TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CHECK (status <> 'lunas' OR lunas_pada IS NOT NULL)
);
CREATE INDEX idx_invoices_order ON invoices(order_id);
CREATE INDEX idx_invoices_due   ON invoices(status, jatuh_tempo);
CREATE UNIQUE INDEX uq_invoices_open_order   ON invoices(order_id)        WHERE status = 'terbuka';
CREATE UNIQUE INDEX uq_invoices_open_nominal ON invoices(nominal_tagihan) WHERE status = 'terbuka';

CREATE TABLE payments (
    id                SERIAL PRIMARY KEY,
    invoice_id        INT            NOT NULL REFERENCES invoices(id),
    account_id        INT            NOT NULL REFERENCES payment_accounts(id),
    metode            VARCHAR(20)    NOT NULL DEFAULT 'transfer_manual',
    bukti_url         VARCHAR(255)   NOT NULL,
    bukti_nama        VARCHAR(150)   NOT NULL,
    bukti_mime        VARCHAR(50)    NOT NULL CHECK (bukti_mime IN ('image/jpeg', 'image/png', 'application/pdf')),
    status            payment_status NOT NULL DEFAULT 'menunggu',
    nominal_diterima  INT            CHECK (nominal_diterima IS NULL OR nominal_diterima > 0),
    alasan            TEXT,
    catatan           TEXT,
    diajukan_pada     TIMESTAMPTZ    NOT NULL DEFAULT now(),
    diproses_pada     TIMESTAMPTZ,
    diproses_oleh     INT            REFERENCES users(id),
    CHECK (status <> 'diterima' OR nominal_diterima IS NOT NULL),
    CHECK (status <> 'ditolak'  OR (alasan IS NOT NULL AND alasan <> ''))
);
CREATE INDEX idx_payments_invoice ON payments(invoice_id);
CREATE INDEX idx_payments_queue   ON payments(status, diajukan_pada);
CREATE UNIQUE INDEX uq_payments_waiting ON payments(invoice_id) WHERE status = 'menunggu';

CREATE TABLE refunds (
    id           SERIAL PRIMARY KEY,
    order_id     INT          NOT NULL REFERENCES orders(id),
    jumlah       INT          NOT NULL CHECK (jumlah > 0),
    alasan       TEXT         NOT NULL,
    tujuan       VARCHAR(150) NOT NULL,
    dibuat_oleh  INT          REFERENCES users(id),
    waktu        TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- #####################################################################
-- BAGIAN 3 — MODUL STOK BAHAN + BOM
-- #####################################################################
CREATE TYPE material_group     AS ENUM ('bahan_dasar', 'tinta', 'film', 'kemasan', 'aksesori', 'paket');
CREATE TYPE material_unit      AS ENUM ('pcs', 'gram', 'meter', 'lembar', 'ml');
CREATE TYPE reservation_status AS ENUM ('aktif', 'terpakai', 'dilepas');
CREATE TYPE movement_type      AS ENUM ('reservasi', 'lepas_reservasi', 'pemakaian', 'pembelian', 'penyesuaian');

CREATE TABLE materials (
    id                   SERIAL PRIMARY KEY,
    kode                 VARCHAR(30)    NOT NULL UNIQUE,
    nama                 VARCHAR(120)   NOT NULL,
    kelompok             material_group NOT NULL,
    satuan               material_unit  NOT NULL,
    product_id           INT            REFERENCES products(id),
    fabric_id            INT            REFERENCES fabrics(id),
    warna                CHAR(7)        CHECK (warna IS NULL OR warna ~ '^#[0-9A-F]{6}$'),
    size                 size_key,
    on_hand              NUMERIC(12,3)  NOT NULL DEFAULT 0 CHECK (on_hand >= 0),
    reserved             NUMERIC(12,3)  NOT NULL DEFAULT 0 CHECK (reserved >= 0),
    stok_minimum         NUMERIC(12,3)  NOT NULL DEFAULT 0 CHECK (stok_minimum >= 0),
    harga_beli_terakhir  INT            NOT NULL DEFAULT 0 CHECK (harga_beli_terakhir >= 0),
    aktif                BOOLEAN        NOT NULL DEFAULT TRUE,
    created_at           TIMESTAMPTZ    NOT NULL DEFAULT now(),
    CHECK (reserved <= on_hand),
    CHECK (kelompok <> 'bahan_dasar'
           OR (product_id IS NOT NULL AND fabric_id IS NOT NULL AND warna IS NOT NULL AND size IS NOT NULL)),
    CHECK (kelompok <> 'paket' OR (on_hand = 0 AND reserved = 0))
);
CREATE INDEX idx_materials_group ON materials(kelompok);
CREATE UNIQUE INDEX uq_materials_base ON materials(product_id, fabric_id, warna, size)
    WHERE kelompok = 'bahan_dasar';

CREATE TABLE material_components (
    parent_id  INT           NOT NULL REFERENCES materials(id),
    child_id   INT           NOT NULL REFERENCES materials(id),
    qty        NUMERIC(12,3) NOT NULL CHECK (qty > 0),
    PRIMARY KEY (parent_id, child_id),
    CHECK (parent_id <> child_id)
);

CREATE TABLE product_bom (
    product_id   INT           NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    material_id  INT           NOT NULL REFERENCES materials(id),
    qty_per_pcs  NUMERIC(12,3) NOT NULL CHECK (qty_per_pcs > 0),
    PRIMARY KEY (product_id, material_id)
);

CREATE TABLE technique_bom (
    technique_id     INT           NOT NULL REFERENCES print_techniques(id) ON DELETE CASCADE,
    print_size_kode  VARCHAR(10)   NOT NULL REFERENCES print_sizes(kode),
    material_id      INT           NOT NULL REFERENCES materials(id),
    qty_per_pcs      NUMERIC(12,3) NOT NULL CHECK (qty_per_pcs > 0),
    PRIMARY KEY (technique_id, print_size_kode, material_id)
);

CREATE TABLE stock_reservations (
    order_id     INT                NOT NULL REFERENCES orders(id),
    material_id  INT                NOT NULL REFERENCES materials(id),
    qty          NUMERIC(12,3)      NOT NULL CHECK (qty > 0),
    status       reservation_status NOT NULL DEFAULT 'aktif',
    updated_at   TIMESTAMPTZ        NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, material_id)
);

CREATE TABLE material_purchases (
    id           SERIAL PRIMARY KEY,
    tanggal      DATE         NOT NULL DEFAULT current_date,
    pemasok      VARCHAR(120) NOT NULL,
    catatan      TEXT,
    total        INT          NOT NULL DEFAULT 0 CHECK (total >= 0),
    dibuat_oleh  INT          REFERENCES users(id),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE material_purchase_items (
    id            SERIAL PRIMARY KEY,
    purchase_id   INT           NOT NULL REFERENCES material_purchases(id) ON DELETE CASCADE,
    material_id   INT           NOT NULL REFERENCES materials(id),
    qty           NUMERIC(12,3) NOT NULL CHECK (qty > 0),
    harga_satuan  INT           NOT NULL CHECK (harga_satuan >= 0),
    subtotal      INT           GENERATED ALWAYS AS (round(qty * harga_satuan)::int) STORED
);

CREATE TABLE stock_movements (
    id              BIGSERIAL PRIMARY KEY,
    material_id     INT           NOT NULL REFERENCES materials(id),
    jenis           movement_type NOT NULL,
    qty             NUMERIC(12,3) NOT NULL CHECK (qty > 0),
    delta_on_hand   NUMERIC(12,3) NOT NULL DEFAULT 0,
    delta_reserved  NUMERIC(12,3) NOT NULL DEFAULT 0,
    saldo_on_hand   NUMERIC(12,3) NOT NULL,
    saldo_reserved  NUMERIC(12,3) NOT NULL,
    harga_satuan    INT,
    order_id        INT           REFERENCES orders(id),
    purchase_id     INT           REFERENCES material_purchases(id),
    catatan         VARCHAR(255),
    oleh            INT           REFERENCES users(id),
    waktu           TIMESTAMPTZ   NOT NULL DEFAULT now(),
    CHECK (delta_on_hand <> 0 OR delta_reserved <> 0)
);
CREATE INDEX idx_movements_material ON stock_movements(material_id, waktu);
CREATE INDEX idx_movements_order    ON stock_movements(order_id);

CREATE TABLE expenses (
    id           SERIAL PRIMARY KEY,
    tanggal      DATE         NOT NULL,
    deskripsi    VARCHAR(255) NOT NULL,
    jumlah       INT          NOT NULL CHECK (jumlah > 0),
    created_by   INT          REFERENCES users(id),
    purchase_id  INT          UNIQUE REFERENCES material_purchases(id),
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- #####################################################################
-- BAGIAN 4 — FUNGSI, TRIGGER, VIEW
-- Backend menjalankan SET LOCAL app.user_id / app.status_note di awal transaksi.
-- Kesalahan bisnis dilempar sebagai: KODE_ERROR: pesan (dibaca backend → HTTP 409/422).
-- #####################################################################

-- ---------- Utilitas ----------
CREATE OR REPLACE FUNCTION fn_setting(p_key TEXT) RETURNS TEXT LANGUAGE sql STABLE AS $$
    SELECT value FROM store_settings WHERE key = p_key
$$;

CREATE OR REPLACE FUNCTION fn_actor() RETURNS INT LANGUAGE sql STABLE AS $$
    SELECT NULLIF(current_setting('app.user_id', true), '')::int
$$;

CREATE OR REPLACE FUNCTION fn_order_total(p_order INT) RETURNS INT LANGUAGE sql STABLE AS $$
    SELECT COALESCE(harga_final, estimasi_total) FROM orders WHERE id = p_order
$$;

-- ---------- Riwayat status ----------
CREATE OR REPLACE FUNCTION trg_order_status_history() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
        INSERT INTO order_status_history(order_id, status, changed_by, catatan)
        VALUES (NEW.id, NEW.status, fn_actor(), NULLIF(current_setting('app.status_note', true), ''));
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION trg_order_status_history_after() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO order_status_history(order_id, status, changed_by, catatan)
    VALUES (NEW.id, NEW.status, fn_actor(), 'Pesanan dibuat');
    RETURN NULL;
END $$;

-- ---------- Penjaga transisi status + syarat lunas ----------
CREATE OR REPLACE FUNCTION trg_orders_guard() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_ok BOOLEAN;
BEGIN
    IF NEW.status = OLD.status THEN
        RETURN NEW;
    END IF;
    v_ok := CASE OLD.status
        WHEN 'pending'             THEN NEW.status IN ('perlu_klarifikasi', 'menunggu_pembayaran', 'dibatalkan')
        WHEN 'perlu_klarifikasi'   THEN NEW.status IN ('pending', 'menunggu_pembayaran', 'dibatalkan')
        WHEN 'menunggu_pembayaran' THEN NEW.status IN ('menunggu_verifikasi', 'dibatalkan')
        WHEN 'menunggu_verifikasi' THEN NEW.status IN ('menunggu_pembayaran', 'diproses', 'dibatalkan')
        WHEN 'diproses'            THEN NEW.status IN ('dikirim', 'selesai', 'dibatalkan')
        WHEN 'dikirim'             THEN NEW.status IN ('selesai', 'dibatalkan')
        ELSE FALSE
    END;
    IF NOT v_ok THEN
        RAISE EXCEPTION 'TRANSISI_ILEGAL: % → %', OLD.status, NEW.status;
    END IF;

    IF NEW.status = 'diproses' AND NOT EXISTS (
        SELECT 1 FROM invoices WHERE order_id = NEW.id AND tahap IN ('penuh', 'dp') AND status = 'lunas') THEN
        RAISE EXCEPTION 'BELUM_LUNAS: tagihan pertama pesanan % belum lunas', NEW.kode;
    END IF;

    IF NEW.status IN ('dikirim', 'selesai') AND (
           EXISTS (SELECT 1 FROM invoices WHERE order_id = NEW.id AND status = 'terbuka')
        OR COALESCE(NEW.harga_final, NEW.estimasi_total) >
           (SELECT COALESCE(SUM(nominal_dasar), 0) FROM invoices WHERE order_id = NEW.id AND status = 'lunas')) THEN
        RAISE EXCEPTION 'BELUM_LUNAS: pesanan % belum lunas', NEW.kode;
    END IF;
    RETURN NEW;
END $$;

-- ---------- Pembayaran: nomor dan penerbitan tagihan ----------
CREATE OR REPLACE FUNCTION fn_next_invoice_no() RETURNS VARCHAR LANGUAGE plpgsql AS $$
DECLARE
    v_periode CHAR(4) := to_char(now(), 'YYMM');
    v_no      INT;
BEGIN
    INSERT INTO invoice_counters(periode, nomor_terakhir) VALUES (v_periode, 1)
    ON CONFLICT (periode) DO UPDATE SET nomor_terakhir = invoice_counters.nomor_terakhir + 1
    RETURNING nomor_terakhir INTO v_no;
    RETURN 'INV-' || v_periode || '-' || lpad(v_no::text, 4, '0');
END $$;

CREATE OR REPLACE FUNCTION fn_invoice_base(p_order INT, p_tahap invoice_stage) RETURNS INT LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_total INT := fn_order_total(p_order);
BEGIN
    RETURN CASE p_tahap
        WHEN 'penuh'     THEN v_total
        WHEN 'dp'        THEN (round(v_total * fn_setting('dp_persen')::numeric / 100, -3))::int
        WHEN 'pelunasan' THEN v_total - (SELECT COALESCE(SUM(nominal_dasar), 0) FROM invoices
                                          WHERE order_id = p_order AND status = 'lunas')
    END;
END $$;

-- Memilih kode unik acak yang tidak bentrok dengan tagihan terbuka lain (coba ulang ≤ 10 kali)
CREATE OR REPLACE FUNCTION fn_pick_unique_code(p_base INT, p_except INT DEFAULT NULL) RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    v_max  INT := LEAST(fn_setting('kode_unik_maks')::int, p_base - 1, 499);
    v_kode INT;
BEGIN
    IF v_max < 1 THEN
        RETURN 0;
    END IF;
    FOR i IN 1..10 LOOP
        v_kode := 1 + floor(random() * v_max)::int;
        IF NOT EXISTS (SELECT 1 FROM invoices WHERE status = 'terbuka'
                          AND nominal_tagihan = p_base - v_kode
                          AND id IS DISTINCT FROM p_except) THEN
            RETURN v_kode;
        END IF;
    END LOOP;
    RAISE EXCEPTION 'KODE_UNIK_PENUH: gagal memilih kode unik untuk nominal %', p_base;
END $$;

CREATE OR REPLACE FUNCTION fn_issue_invoice(p_order INT, p_tahap invoice_stage) RETURNS invoices LANGUAGE plpgsql AS $$
DECLARE
    v_base INT := fn_invoice_base(p_order, p_tahap);
    v_due  TIMESTAMPTZ;
    v_inv  invoices;
BEGIN
    IF v_base IS NULL OR v_base <= 0 THEN
        RAISE EXCEPTION 'NOMINAL_TIDAK_VALID: nominal tagihan % untuk pesanan %', v_base, p_order;
    END IF;
    v_due := CASE WHEN p_tahap = 'pelunasan'
                  THEN now() + make_interval(days  => fn_setting('pelunasan_hari')::int)
                  ELSE now() + make_interval(hours => fn_setting('batas_bayar_jam')::int) END;
    INSERT INTO invoices(no, order_id, tahap, nominal_dasar, kode_unik, jatuh_tempo)
    VALUES (fn_next_invoice_no(), p_order, p_tahap, v_base, fn_pick_unique_code(v_base), v_due)
    RETURNING * INTO v_inv;
    RETURN v_inv;
END $$;

CREATE OR REPLACE FUNCTION fn_change_term(p_order INT, p_termin invoice_stage) RETURNS invoices LANGUAGE plpgsql AS $$
DECLARE
    v_inv  invoices;
    v_base INT;
BEGIN
    IF p_termin NOT IN ('penuh', 'dp') THEN
        RAISE EXCEPTION 'TERMIN_TIDAK_VALID: %', p_termin;
    END IF;
    SELECT * INTO v_inv FROM invoices
     WHERE order_id = p_order AND status = 'terbuka' AND tahap IN ('penuh', 'dp') FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TAGIHAN_TIDAK_ADA: pesanan % tidak punya tagihan pertama yang terbuka', p_order;
    END IF;
    IF EXISTS (SELECT 1 FROM payments WHERE invoice_id = v_inv.id AND status = 'menunggu') THEN
        RAISE EXCEPTION 'SUDAH_DIPROSES: bukti sedang diperiksa, termin terkunci';
    END IF;
    IF p_termin = 'dp' AND fn_order_total(p_order) < fn_setting('minimal_dp')::int THEN
        RAISE EXCEPTION 'DP_TIDAK_TERSEDIA: total di bawah minimal DP';
    END IF;
    v_base := fn_invoice_base(p_order, p_termin);
    UPDATE invoices
       SET tahap = p_termin, nominal_dasar = v_base, kode_unik = fn_pick_unique_code(v_base, v_inv.id)
     WHERE id = v_inv.id
    RETURNING * INTO v_inv;
    RETURN v_inv;
END $$;

-- ---------- Pembayaran: verifikasi, penolakan, perpanjangan, kedaluwarsa ----------
CREATE OR REPLACE FUNCTION fn_verify_payment(p_payment INT, p_nominal INT, p_paksa BOOLEAN DEFAULT FALSE,
                                             p_catatan TEXT DEFAULT NULL) RETURNS invoices LANGUAGE plpgsql AS $$
DECLARE
    v_pay payments;
    v_inv invoices;
BEGIN
    SELECT * INTO v_pay FROM payments WHERE id = p_payment FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'TIDAK_DITEMUKAN: pembayaran %', p_payment;
    END IF;
    SELECT * INTO v_inv FROM invoices WHERE id = v_pay.invoice_id FOR UPDATE;
    IF v_pay.status <> 'menunggu' OR v_inv.status <> 'terbuka' THEN
        RAISE EXCEPTION 'SUDAH_DIPROSES: pembayaran % sudah diproses', p_payment;
    END IF;
    IF p_nominal <> v_inv.nominal_tagihan THEN
        IF NOT p_paksa THEN
            RAISE EXCEPTION 'NOMINAL_TIDAK_SESUAI: tagihan %, masuk %', v_inv.nominal_tagihan, p_nominal;
        ELSIF COALESCE(btrim(p_catatan), '') = '' THEN
            RAISE EXCEPTION 'CATATAN_WAJIB: nominal berbeda wajib diberi catatan';
        END IF;
    END IF;

    UPDATE payments
       SET status = 'diterima', nominal_diterima = p_nominal, catatan = p_catatan,
           diproses_pada = now(), diproses_oleh = fn_actor()
     WHERE id = p_payment;
    UPDATE invoices SET status = 'lunas', lunas_pada = now() WHERE id = v_inv.id
    RETURNING * INTO v_inv;

    IF v_inv.tahap IN ('penuh', 'dp') THEN
        -- trigger orders_stock mereservasi bahan; STOK_KURANG membatalkan seluruh transaksi
        UPDATE orders SET status = 'diproses' WHERE id = v_inv.order_id;
    END IF;
    IF v_inv.tahap = 'dp' THEN
        PERFORM fn_issue_invoice(v_inv.order_id, 'pelunasan');
    END IF;
    RETURN v_inv;
END $$;

CREATE OR REPLACE FUNCTION fn_reject_payment(p_payment INT, p_alasan TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_pay payments;
    v_inv invoices;
BEGIN
    IF COALESCE(btrim(p_alasan), '') = '' THEN
        RAISE EXCEPTION 'ALASAN_WAJIB: penolakan wajib beralasan';
    END IF;
    SELECT * INTO v_pay FROM payments WHERE id = p_payment FOR UPDATE;
    IF NOT FOUND OR v_pay.status <> 'menunggu' THEN
        RAISE EXCEPTION 'SUDAH_DIPROSES: pembayaran % sudah diproses', p_payment;
    END IF;
    UPDATE payments SET status = 'ditolak', alasan = p_alasan, diproses_pada = now(), diproses_oleh = fn_actor()
     WHERE id = p_payment;
    SELECT * INTO v_inv FROM invoices WHERE id = v_pay.invoice_id;
    IF v_inv.tahap IN ('penuh', 'dp') THEN
        UPDATE orders SET status = 'menunggu_pembayaran'
         WHERE id = v_inv.order_id AND status = 'menunggu_verifikasi';
    END IF;
END $$;

CREATE OR REPLACE FUNCTION fn_extend_invoice(p_no VARCHAR, p_jam INT) RETURNS invoices LANGUAGE plpgsql AS $$
DECLARE
    v_inv invoices;
BEGIN
    IF p_jam NOT IN (6, 24, 48) THEN
        RAISE EXCEPTION 'JAM_TIDAK_VALID: pilih 6, 24, atau 48 jam';
    END IF;
    SELECT * INTO v_inv FROM invoices WHERE no = p_no FOR UPDATE;
    IF NOT FOUND OR v_inv.status <> 'terbuka' THEN
        RAISE EXCEPTION 'TAGIHAN_KEDALUWARSA: tagihan % tidak terbuka', p_no;
    END IF;
    IF v_inv.diperpanjang >= fn_setting('maks_perpanjang')::int THEN
        RAISE EXCEPTION 'BATAS_PERPANJANG: tagihan % sudah diperpanjang % kali', p_no, v_inv.diperpanjang;
    END IF;
    UPDATE invoices
       SET jatuh_tempo = GREATEST(jatuh_tempo, now()) + make_interval(hours => p_jam),
           diperpanjang = diperpanjang + 1
     WHERE id = v_inv.id
    RETURNING * INTO v_inv;
    RETURN v_inv;
END $$;

-- Dipanggil penjadwal backend setiap menit. Idempoten: panggilan berulang tidak mengubah apa pun lagi.
CREATE OR REPLACE FUNCTION fn_expire_invoices() RETURNS INT LANGUAGE plpgsql AS $$
DECLARE
    r       RECORD;
    v_count INT := 0;
BEGIN
    PERFORM set_config('app.status_note', 'Batas bayar terlewati', true);
    FOR r IN
        SELECT i.id, i.order_id FROM invoices i
         WHERE i.status = 'terbuka' AND i.tahap IN ('penuh', 'dp') AND i.jatuh_tempo < now()
           AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id AND p.status = 'menunggu')
         ORDER BY i.id
         FOR UPDATE OF i SKIP LOCKED
    LOOP
        UPDATE invoices SET status = 'kedaluwarsa' WHERE id = r.id;
        UPDATE orders SET status = 'dibatalkan'
         WHERE id = r.order_id AND status IN ('menunggu_pembayaran', 'menunggu_verifikasi');
        v_count := v_count + 1;
    END LOOP;
    PERFORM set_config('app.status_note', '', true);
    RETURN v_count;
END $$;

-- ---------- Pembayaran: QRIS dinamis per tagihan ----------
-- CRC-16/CCITT-FALSE (polinom 0x1021, awal 0xFFFF): checksum tag 63 pada standar QRIS (EMVCo)
CREATE OR REPLACE FUNCTION fn_crc16_ccitt(p_text TEXT) RETURNS CHAR(4) LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
    v_crc   INT   := 65535;
    v_bytes BYTEA := convert_to(p_text, 'UTF8');
BEGIN
    FOR i IN 0 .. length(v_bytes) - 1 LOOP
        v_crc := v_crc # (get_byte(v_bytes, i) << 8);
        FOR j IN 1 .. 8 LOOP
            IF (v_crc & 32768) <> 0 THEN
                v_crc := ((v_crc << 1) # 4129) & 65535;
            ELSE
                v_crc := (v_crc << 1) & 65535;
            END IF;
        END LOOP;
    END LOOP;
    RETURN upper(lpad(to_hex(v_crc), 4, '0'));
END $$;

-- Mengubah teks QRIS statis menjadi QRIS dinamis berisi nominal:
-- tag 01 '11' -> '12', tag 54 (nominal) disisipkan urut tag, tag 63 (CRC) dihitung ulang.
CREATE OR REPLACE FUNCTION fn_qris_dynamic(p_payload TEXT, p_nominal INT) RETURNS TEXT LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE
    v_pos  INT  := 1;
    v_tag  TEXT;
    v_len  INT;
    v_val  TEXT;
    v_amt  TEXT := p_nominal::text;
    v_out  TEXT := '';
    v_sisip BOOLEAN := false;
BEGIN
    IF p_payload IS NULL OR left(p_payload, 6) <> '000201'
       OR right(p_payload, 8) !~ '^6304[0-9A-Fa-f]{4}$'
       OR fn_crc16_ccitt(left(p_payload, -4)) <> upper(right(p_payload, 4)) THEN
        RAISE EXCEPTION 'QRIS_TIDAK_VALID: teks QRIS tidak dikenali atau checksum salah';
    END IF;
    IF p_nominal IS NULL OR p_nominal <= 0 THEN
        RAISE EXCEPTION 'NOMINAL_TIDAK_VALID: nominal QRIS %', p_nominal;
    END IF;
    WHILE v_pos <= length(p_payload) LOOP
        IF substr(p_payload, v_pos, 4) !~ '^[0-9]{4}$' THEN
            RAISE EXCEPTION 'QRIS_TIDAK_VALID: struktur TLV rusak di posisi %', v_pos;
        END IF;
        v_tag := substr(p_payload, v_pos, 2);
        v_len := substr(p_payload, v_pos + 2, 2)::int;
        v_val := substr(p_payload, v_pos + 4, v_len);
        v_pos := v_pos + 4 + v_len;
        CONTINUE WHEN v_tag IN ('54', '63');
        IF NOT v_sisip AND v_tag > '54' THEN
            v_out := v_out || '54' || lpad(length(v_amt)::text, 2, '0') || v_amt;
            v_sisip := true;
        END IF;
        IF v_tag = '01' THEN
            v_val := '12';
        END IF;
        v_out := v_out || v_tag || lpad(length(v_val)::text, 2, '0') || v_val;
    END LOOP;
    IF NOT v_sisip THEN
        v_out := v_out || '54' || lpad(length(v_amt)::text, 2, '0') || v_amt;
    END IF;
    v_out := v_out || '6304';
    RETURN v_out || fn_crc16_ccitt(v_out);
END $$;

-- QR dinamis untuk satu tagihan terbuka dan satu kanal QRIS. NULL jika kanal hanya punya gambar statis.
CREATE OR REPLACE FUNCTION fn_invoice_qris(p_invoice INT, p_account INT) RETURNS TEXT LANGUAGE plpgsql STABLE AS $$
DECLARE
    v_inv invoices;
    v_acc payment_accounts;
BEGIN
    SELECT * INTO v_inv FROM invoices WHERE id = p_invoice;
    IF NOT FOUND OR v_inv.status <> 'terbuka' THEN
        RAISE EXCEPTION 'TAGIHAN_TIDAK_ADA: tagihan % tidak terbuka', p_invoice;
    END IF;
    SELECT * INTO v_acc FROM payment_accounts WHERE id = p_account AND aktif AND metode = 'qris';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'KANAL_TIDAK_VALID: kanal % bukan QRIS aktif', p_account;
    END IF;
    IF v_acc.qris_payload IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN fn_qris_dynamic(v_acc.qris_payload, v_inv.nominal_tagihan);
END $$;

-- ---------- Pembayaran: trigger ----------
CREATE OR REPLACE FUNCTION trg_orders_payment() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status = 'menunggu_pembayaran'
       AND (TG_OP = 'INSERT' OR OLD.status IN ('pending', 'perlu_klarifikasi'))
       AND NOT EXISTS (SELECT 1 FROM invoices WHERE order_id = NEW.id AND status IN ('terbuka', 'lunas')) THEN
        PERFORM fn_issue_invoice(NEW.id, 'penuh');
    ELSIF TG_OP = 'UPDATE' AND NEW.status = 'dibatalkan' THEN
        UPDATE payments SET status = 'ditolak', alasan = 'Pesanan dibatalkan', diproses_pada = now()
         WHERE status = 'menunggu' AND invoice_id IN (SELECT id FROM invoices WHERE order_id = NEW.id);
        UPDATE invoices SET status = 'batal' WHERE order_id = NEW.id AND status = 'terbuka';
    END IF;
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION trg_payments_after_insert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_inv invoices;
BEGIN
    SELECT * INTO v_inv FROM invoices WHERE id = NEW.invoice_id;
    IF v_inv.status <> 'terbuka' THEN
        RAISE EXCEPTION 'TAGIHAN_KEDALUWARSA: tagihan % berstatus %', v_inv.no, v_inv.status;
    END IF;
    IF v_inv.tahap IN ('penuh', 'dp') THEN
        UPDATE orders SET status = 'menunggu_verifikasi'
         WHERE id = v_inv.order_id AND status = 'menunggu_pembayaran';
    END IF;
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION trg_refunds_limit() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_masuk  INT;
    v_keluar INT;
BEGIN
    PERFORM 1 FROM orders WHERE id = NEW.order_id FOR UPDATE;   -- serialisasi refund per pesanan
    SELECT COALESCE(SUM(p.nominal_diterima), 0) INTO v_masuk
      FROM payments p JOIN invoices i ON i.id = p.invoice_id
     WHERE i.order_id = NEW.order_id AND p.status = 'diterima';
    SELECT COALESCE(SUM(jumlah), 0) INTO v_keluar FROM refunds WHERE order_id = NEW.order_id;
    IF v_keluar + NEW.jumlah > v_masuk THEN
        RAISE EXCEPTION 'REFUND_MELEBIHI: diterima %, sudah direfund %, diminta %', v_masuk, v_keluar, NEW.jumlah;
    END IF;
    RETURN NEW;
END $$;

-- ---------- Stok: kebutuhan bahan ----------
-- Kebutuhan bahan DAUN satu pesanan (paket diurai rekursif)
CREATE OR REPLACE FUNCTION fn_order_requirements(p_order INT)
RETURNS TABLE(material_id INT, qty NUMERIC) LANGUAGE sql STABLE AS $$
    WITH RECURSIVE direct AS (
        -- 1) bahan dasar per ukuran
        SELECT m.id AS material_id, s.qty::numeric AS qty
          FROM order_items oi
          JOIN order_item_sizes s ON s.order_item_id = oi.id
          JOIN materials m ON m.kelompok = 'bahan_dasar' AND m.product_id = oi.product_id
                          AND m.fabric_id = oi.fabric_id AND m.warna = upper(oi.warna_kain) AND m.size = s.size
         WHERE oi.order_id = p_order
        UNION ALL
        -- 2) resep produk
        SELECT pb.material_id, pb.qty_per_pcs * oi.quantity
          FROM order_items oi JOIN product_bom pb ON pb.product_id = oi.product_id
         WHERE oi.order_id = p_order
        UNION ALL
        -- 3) resep teknik × ukuran cetak
        SELECT tb.material_id, tb.qty_per_pcs * oi.quantity
          FROM order_items oi
          JOIN technique_bom tb ON tb.technique_id = oi.technique_id AND tb.print_size_kode = oi.print_size_kode
         WHERE oi.order_id = p_order
    ),
    tree(material_id, qty, depth) AS (
        SELECT material_id, qty, 1 FROM direct
        UNION ALL
        SELECT mc.child_id, t.qty * mc.qty, t.depth + 1
          FROM tree t JOIN material_components mc ON mc.parent_id = t.material_id
         WHERE t.depth < 10
    )
    SELECT t.material_id, SUM(t.qty)
      FROM tree t JOIN materials m ON m.id = t.material_id
     WHERE m.kelompok <> 'paket'
     GROUP BY t.material_id
$$;

-- Item + ukuran yang bahan dasarnya belum terdaftar
CREATE OR REPLACE FUNCTION fn_missing_base(p_order INT)
RETURNS TABLE(order_item_id INT, size size_key, qty INT) LANGUAGE sql STABLE AS $$
    SELECT oi.id, s.size, s.qty
      FROM order_items oi JOIN order_item_sizes s ON s.order_item_id = oi.id
     WHERE oi.order_id = p_order
       AND NOT EXISTS (SELECT 1 FROM materials m
                        WHERE m.kelompok = 'bahan_dasar' AND m.product_id = oi.product_id
                          AND m.fabric_id = oi.fabric_id AND m.warna = upper(oi.warna_kain) AND m.size = s.size)
$$;

CREATE OR REPLACE FUNCTION fn_check_availability(p_order INT)
RETURNS TABLE(material_id INT, butuh NUMERIC, tersedia NUMERIC, kurang NUMERIC) LANGUAGE sql STABLE AS $$
    SELECT r.material_id, r.qty, m.on_hand - m.reserved, GREATEST(r.qty - (m.on_hand - m.reserved), 0)
      FROM fn_order_requirements(p_order) r JOIN materials m ON m.id = r.material_id
$$;

-- ---------- Stok: satu-satunya jalan mengubah on_hand / reserved ----------
CREATE OR REPLACE FUNCTION fn_stock_move(p_material INT, p_jenis movement_type, p_qty NUMERIC,
                                         p_order INT DEFAULT NULL, p_purchase INT DEFAULT NULL,
                                         p_harga INT DEFAULT NULL, p_catatan TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    d_on  NUMERIC := 0;
    d_res NUMERIC := 0;
    v_m   materials;
BEGIN
    IF p_qty = 0 OR (p_jenis <> 'penyesuaian' AND p_qty < 0) THEN
        RAISE EXCEPTION 'QTY_TIDAK_VALID: % untuk %', p_qty, p_jenis;
    END IF;
    CASE p_jenis
        WHEN 'reservasi'       THEN d_res := p_qty;
        WHEN 'lepas_reservasi' THEN d_res := -p_qty;
        WHEN 'pemakaian'       THEN d_on := -p_qty; d_res := -p_qty;
        WHEN 'pembelian'       THEN d_on := p_qty;
        WHEN 'penyesuaian'     THEN d_on := p_qty;           -- boleh negatif
    END CASE;
    UPDATE materials SET on_hand = on_hand + d_on, reserved = reserved + d_res
     WHERE id = p_material AND kelompok <> 'paket'
    RETURNING * INTO v_m;                                    -- CHECK menolak stok minus
    IF NOT FOUND THEN
        RAISE EXCEPTION 'BAHAN_TIDAK_VALID: bahan % tidak ada atau berupa paket', p_material;
    END IF;
    INSERT INTO stock_movements(material_id, jenis, qty, delta_on_hand, delta_reserved, saldo_on_hand,
                                saldo_reserved, harga_satuan, order_id, purchase_id, catatan, oleh)
    VALUES (p_material, p_jenis, abs(p_qty), d_on, d_res, v_m.on_hand, v_m.reserved,
            COALESCE(p_harga, v_m.harga_beli_terakhir), p_order, p_purchase, p_catatan, fn_actor());
END $$;

CREATE OR REPLACE FUNCTION fn_reserve_order(p_order INT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    v_kode  VARCHAR;
    v_short TEXT;
    r       RECORD;
BEGIN
    SELECT kode INTO v_kode FROM orders WHERE id = p_order;
    IF EXISTS (SELECT 1 FROM fn_missing_base(p_order)) THEN
        RAISE EXCEPTION 'BAHAN_DASAR_BELUM_TERDAFTAR: pesanan % punya item tanpa bahan dasar', v_kode;
    END IF;
    -- kunci baris bahan berurutan menurut id (mencegah deadlock)
    PERFORM 1 FROM materials
     WHERE id IN (SELECT material_id FROM fn_order_requirements(p_order)) ORDER BY id FOR UPDATE;
    SELECT string_agg(format('%s: butuh %s, tersedia %s, kurang %s', m.nama,
                             c.butuh::float8, c.tersedia::float8, c.kurang::float8), '; ' ORDER BY m.id)
      INTO v_short
      FROM fn_check_availability(p_order) c JOIN materials m ON m.id = c.material_id
     WHERE c.kurang > 0;
    IF v_short IS NOT NULL THEN
        RAISE EXCEPTION 'STOK_KURANG: %', v_short;
    END IF;
    FOR r IN SELECT material_id, qty FROM fn_order_requirements(p_order) ORDER BY material_id LOOP
        PERFORM fn_stock_move(r.material_id, 'reservasi', r.qty, p_order, NULL, NULL, 'Reservasi ' || v_kode);
        INSERT INTO stock_reservations(order_id, material_id, qty) VALUES (p_order, r.material_id, r.qty)
        ON CONFLICT (order_id, material_id)
        DO UPDATE SET qty = EXCLUDED.qty, status = 'aktif', updated_at = now();
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION fn_consume_order(p_order INT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    r RECORD;
    v_kode VARCHAR := (SELECT kode FROM orders WHERE id = p_order);
BEGIN
    FOR r IN SELECT material_id, qty FROM stock_reservations
              WHERE order_id = p_order AND status = 'aktif' ORDER BY material_id FOR UPDATE LOOP
        PERFORM fn_stock_move(r.material_id, 'pemakaian', r.qty, p_order, NULL, NULL, 'Dipakai ' || v_kode);
    END LOOP;
    UPDATE stock_reservations SET status = 'terpakai', updated_at = now()
     WHERE order_id = p_order AND status = 'aktif';
END $$;

CREATE OR REPLACE FUNCTION fn_release_order(p_order INT) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE
    r RECORD;
    v_kode VARCHAR := (SELECT kode FROM orders WHERE id = p_order);
BEGIN
    FOR r IN SELECT material_id, qty FROM stock_reservations
              WHERE order_id = p_order AND status = 'aktif' ORDER BY material_id FOR UPDATE LOOP
        PERFORM fn_stock_move(r.material_id, 'lepas_reservasi', r.qty, p_order, NULL, NULL, 'Batal ' || v_kode);
    END LOOP;
    UPDATE stock_reservations SET status = 'dilepas', updated_at = now()
     WHERE order_id = p_order AND status = 'aktif';
END $$;

CREATE OR REPLACE FUNCTION fn_adjust_stock(p_material INT, p_delta NUMERIC, p_alasan TEXT) RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
    IF COALESCE(btrim(p_alasan), '') = '' THEN
        RAISE EXCEPTION 'ALASAN_WAJIB: penyesuaian stok wajib beralasan';
    END IF;
    PERFORM 1 FROM materials WHERE id = p_material FOR UPDATE;
    PERFORM fn_stock_move(p_material, 'penyesuaian', p_delta, NULL, NULL, NULL, p_alasan);
END $$;

-- ---------- Stok: trigger ----------
CREATE OR REPLACE FUNCTION trg_orders_stock() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.bahan_khusus THEN
        RETURN NULL;
    END IF;
    IF NEW.status = 'diproses' AND OLD.status <> 'diproses' THEN
        PERFORM fn_reserve_order(NEW.id);
    ELSIF NEW.status IN ('dikirim', 'selesai') AND OLD.status = 'diproses' THEN
        PERFORM fn_consume_order(NEW.id);
    ELSIF NEW.status = 'dibatalkan' AND OLD.status = 'diproses' THEN
        PERFORM fn_release_order(NEW.id);
    END IF;
    RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION trg_components_no_cycle() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF (SELECT kelompok FROM materials WHERE id = NEW.parent_id) <> 'paket' THEN
        RAISE EXCEPTION 'BUKAN_PAKET: bahan % bukan kelompok paket', NEW.parent_id;
    END IF;
    IF EXISTS (
        WITH RECURSIVE down(id) AS (
            SELECT NEW.child_id
            UNION
            SELECT mc.child_id FROM material_components mc JOIN down d ON mc.parent_id = d.id
        )
        SELECT 1 FROM down WHERE id = NEW.parent_id) THEN
        RAISE EXCEPTION 'SIKLUS_BOM: % → % membuat resep melingkar', NEW.parent_id, NEW.child_id;
    END IF;
    RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION trg_movements_append_only() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'MUTASI_TERKUNCI: stock_movements hanya boleh INSERT';
END $$;

CREATE OR REPLACE FUNCTION trg_purchase_items_after_insert() RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    v_p material_purchases;
BEGIN
    PERFORM fn_stock_move(NEW.material_id, 'pembelian', NEW.qty, NULL, NEW.purchase_id, NEW.harga_satuan,
                          'Pembelian #' || NEW.purchase_id);
    UPDATE materials SET harga_beli_terakhir = NEW.harga_satuan WHERE id = NEW.material_id;
    UPDATE material_purchases SET total = total + NEW.subtotal WHERE id = NEW.purchase_id
    RETURNING * INTO v_p;
    IF v_p.total > 0 THEN
        INSERT INTO expenses(tanggal, deskripsi, jumlah, created_by, purchase_id)
        VALUES (v_p.tanggal, 'Pembelian bahan — ' || v_p.pemasok, v_p.total, v_p.dibuat_oleh, v_p.id)
        ON CONFLICT (purchase_id) DO UPDATE SET jumlah = EXCLUDED.jumlah;
    END IF;
    RETURN NULL;
END $$;

-- ---------- Pemasangan trigger ----------
-- Urutan trigger BEFORE pada tabel yang sama mengikuti abjad: orders_guard jalan sebelum orders_status_update.
CREATE TRIGGER orders_guard          BEFORE UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_orders_guard();
CREATE TRIGGER orders_status_insert  AFTER INSERT ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_order_status_history_after();
CREATE TRIGGER orders_status_update  BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_order_status_history();
CREATE TRIGGER orders_payment        AFTER INSERT OR UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_orders_payment();
CREATE TRIGGER orders_stock          AFTER UPDATE OF status ON orders
    FOR EACH ROW EXECUTE FUNCTION trg_orders_stock();
CREATE TRIGGER payments_after_insert AFTER INSERT ON payments
    FOR EACH ROW EXECUTE FUNCTION trg_payments_after_insert();
CREATE TRIGGER refunds_limit         BEFORE INSERT ON refunds
    FOR EACH ROW EXECUTE FUNCTION trg_refunds_limit();
CREATE TRIGGER components_no_cycle   BEFORE INSERT OR UPDATE ON material_components
    FOR EACH ROW EXECUTE FUNCTION trg_components_no_cycle();
CREATE TRIGGER movements_append_only BEFORE UPDATE OR DELETE ON stock_movements
    FOR EACH ROW EXECUTE FUNCTION trg_movements_append_only();
CREATE TRIGGER purchase_items_after_insert AFTER INSERT ON material_purchase_items
    FOR EACH ROW EXECUTE FUNCTION trg_purchase_items_after_insert();

-- ---------- View ----------
CREATE OR REPLACE VIEW v_sales_recap AS
SELECT date_trunc('month', o.created_at)::date AS bulan,
       pc.kode                 AS kategori,
       COUNT(DISTINCT o.id)    AS jumlah_pesanan,
       SUM(oi.quantity)        AS jumlah_unit,
       SUM(oi.subtotal)        AS omzet_estimasi
FROM orders o
JOIN order_items oi        ON oi.order_id = o.id
JOIN products p            ON p.id = oi.product_id
JOIN product_categories pc ON pc.id = p.category_id
WHERE o.status = 'selesai'
GROUP BY 1, 2;

CREATE OR REPLACE VIEW v_order_payment AS
SELECT o.id AS order_id, o.kode,
       COALESCE(o.harga_final, o.estimasi_total) AS total,
       COALESCE(pay.diterima, 0)                 AS total_diterima,
       COALESCE(rf.refund, 0)                    AS total_refund,
       COALESCE(o.harga_final, o.estimasi_total) - COALESCE(inv.lunas, 0) AS sisa,
       CASE WHEN COALESCE(inv.lunas, 0) = 0 THEN 'belum_bayar'
            WHEN COALESCE(inv.lunas, 0) < COALESCE(o.harga_final, o.estimasi_total) THEN 'dp'
            ELSE 'lunas' END AS status_bayar
FROM orders o
LEFT JOIN (SELECT order_id, SUM(nominal_dasar) AS lunas FROM invoices WHERE status = 'lunas'
            GROUP BY order_id) inv ON inv.order_id = o.id
LEFT JOIN (SELECT i.order_id, SUM(p.nominal_diterima) AS diterima
             FROM payments p JOIN invoices i ON i.id = p.invoice_id
            WHERE p.status = 'diterima' GROUP BY i.order_id) pay ON pay.order_id = o.id
LEFT JOIN (SELECT order_id, SUM(jumlah) AS refund FROM refunds GROUP BY order_id) rf ON rf.order_id = o.id;

CREATE OR REPLACE VIEW v_payment_queue AS
SELECT p.id AS payment_id, i.no AS invoice_no, i.tahap, o.kode AS order_kode, u.nama AS pelanggan,
       i.nominal_tagihan, pa.nama AS kanal, p.bukti_url, p.diajukan_pada,
       now() - p.diajukan_pada AS umur_antrean
FROM payments p
JOIN invoices i          ON i.id = p.invoice_id
JOIN orders o            ON o.id = i.order_id
JOIN users u             ON u.id = o.user_id
JOIN payment_accounts pa ON pa.id = p.account_id
WHERE p.status = 'menunggu';

CREATE OR REPLACE VIEW v_receivables AS
SELECT vp.order_id, vp.kode, o.status, vp.total, vp.total_diterima, vp.sisa,
       i.no AS invoice_no, i.jatuh_tempo,
       (i.jatuh_tempo IS NOT NULL AND i.jatuh_tempo < now()) AS terlambat
FROM v_order_payment vp
JOIN orders o ON o.id = vp.order_id
LEFT JOIN invoices i ON i.order_id = o.id AND i.status = 'terbuka' AND i.tahap = 'pelunasan'
WHERE o.status IN ('diproses', 'dikirim') AND vp.status_bayar <> 'lunas';

CREATE OR REPLACE VIEW v_cash_daily AS
SELECT tanggal, SUM(masuk) AS kas_masuk, SUM(refund) AS refund, SUM(keluar) AS pengeluaran
FROM (
    SELECT diproses_pada::date AS tanggal, nominal_diterima AS masuk, 0 AS refund, 0 AS keluar
      FROM payments WHERE status = 'diterima'
    UNION ALL
    SELECT waktu::date, 0, jumlah, 0 FROM refunds
    UNION ALL
    SELECT tanggal, 0, 0, jumlah FROM expenses
) x
GROUP BY tanggal;

CREATE OR REPLACE VIEW v_material_stock AS
SELECT id, kode, nama, kelompok, satuan, on_hand, reserved, on_hand - reserved AS available, stok_minimum,
       CASE WHEN on_hand - reserved <= 0           THEN 'habis'
            WHEN on_hand - reserved < stok_minimum THEN 'menipis'
            ELSE 'aman' END AS status
FROM materials
WHERE aktif AND kelompok <> 'paket';

CREATE OR REPLACE VIEW v_material_shortage AS
SELECT m.id AS material_id, m.kode, m.nama, m.satuan,
       SUM(r.qty) AS kebutuhan, m.on_hand - m.reserved AS available,
       SUM(r.qty) - (m.on_hand - m.reserved) AS kurang
FROM orders o
CROSS JOIN LATERAL fn_order_requirements(o.id) r
JOIN materials m ON m.id = r.material_id
WHERE o.status IN ('pending', 'perlu_klarifikasi', 'menunggu_pembayaran', 'menunggu_verifikasi')
  AND NOT o.bahan_khusus
GROUP BY m.id
HAVING SUM(r.qty) > m.on_hand - m.reserved;

CREATE OR REPLACE VIEW v_inventory_value AS
SELECT kelompok, COUNT(*) AS jumlah_bahan, SUM(on_hand * harga_beli_terakhir)::bigint AS nilai
FROM materials
WHERE aktif AND kelompok <> 'paket'
GROUP BY kelompok;

CREATE OR REPLACE VIEW v_order_material_cost AS
SELECT order_id, SUM(qty * COALESCE(harga_satuan, 0))::bigint AS hpp_bahan
FROM stock_movements
WHERE jenis = 'pemakaian'
GROUP BY order_id;

-- #####################################################################
-- BAGIAN 5 — DATA AWAL
-- Produk, kain, dan teknik diisi skrip seed backend dari src/mock/data.ts.
-- #####################################################################
INSERT INTO product_categories(kode, nama) VALUES
 ('tshirt','Kaos'),('polo','Polo'),('kemeja','Kemeja'),('hoodie','Hoodie'),('outerwear','Jaket'),
 ('pants','Celana'),('headwear','Topi'),('totebag','Totebag'),('tumbler','Botol/Tumbler');

INSERT INTO print_sizes(kode, label, dimensi, tambahan) VALUES
 ('A3','A3','30 × 42 cm',10000),('A4','A4','21 × 30 cm',5000),('A5','A5','15 × 21 cm',2000),('LOGO','LOGO','10 × 10 cm',0);

INSERT INTO discount_tiers(min_qty, persen, catatan) VALUES
 (12,10,NULL),(50,20,NULL),(100,NULL,'Vendor Pabrik — hubungi kami untuk negosiasi harga.');

INSERT INTO store_settings(key, value) VALUES
 ('biaya_film','150000'),('gratis_film_min_qty','24'),('minimal_order','12'),
 ('batas_bayar_jam','24'),('dp_persen','50'),('minimal_dp','1000000'),('pelunasan_hari','7'),
 ('kode_unik_maks','499'),('maks_perpanjang','3'),('mode_cek_stok','peringatan');

-- Kanal contoh: ganti nomor dan atas nama dengan data mitra sebelum dipakai
-- Teks QRIS contoh (merchant fiktif "FAKELAB DEMO", tidak bisa dibayar). Ganti dengan teks QRIS asli mitra.
INSERT INTO payment_accounts(metode, nama, nomor, atas_nama, gambar_url, qris_payload, urutan) VALUES
 ('bank','BCA','0000000000','FAKELAB (contoh)',NULL,NULL,1),
 ('qris','QRIS Toko',NULL,NULL,'/uploads/qris/contoh.png',
  '00020101021151440014ID.CO.QRIS.WWW0215ID00000000000000303UMI520459995303360'
  || '5802ID5912FAKELAB DEMO6006MALANG6105651416304'
  || fn_crc16_ccitt('00020101021151440014ID.CO.QRIS.WWW0215ID00000000000000303UMI520459995303360'
                    || '5802ID5912FAKELAB DEMO6006MALANG6105651416304'),2),
 ('ewallet','DANA','080000000000','FAKELAB (contoh)',NULL,NULL,3);

INSERT INTO materials(kode, nama, kelompok, satuan, stok_minimum) VALUES
 ('TINTA-PLS-HTM','Tinta plastisol hitam','tinta','gram',1000),
 ('TINTA-PLS-PTH','Tinta plastisol putih','tinta','gram',1000),
 ('FILM-SCREEN','Film screen','film','lembar',5),
 ('PLASTIK-OPP','Plastik OPP 30×40','kemasan','pcs',100),
 ('LABEL-UKURAN','Label ukuran','aksesori','pcs',100),
 ('STIKER-LOGO','Stiker logo FAKELAB','aksesori','pcs',100),
 ('PKT-KEMAS-STD','Paket Kemasan Standar','paket','pcs',0);

INSERT INTO material_components(parent_id, child_id, qty)
SELECT p.id, c.id, 1 FROM materials p, materials c
 WHERE p.kode = 'PKT-KEMAS-STD' AND c.kode IN ('PLASTIK-OPP','LABEL-UKURAN','STIKER-LOGO');

COMMIT;
