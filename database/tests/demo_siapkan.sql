-- =====================================================================
-- FAKELAB — Persiapan demo dua sesi (lihat database/tests/DEMO_DUA_SESI.md)
--
-- Jalankan di DATABASE LOKAL/UJI yang sudah berisi schema.sql + seed_stok.sql,
-- BUKAN di Supabase produksi: data demo disimpan permanen (mutasi stok append-only).
-- Boleh dijalankan ulang sebelum setiap latihan; tiap kali membuat bahan dan pesanan baru.
--
--   psql -U postgres -d fakelab -f database/tests/demo_siapkan.sql
-- =====================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS demo_pesanan (
    peran       CHAR(1) PRIMARY KEY,           -- X, Y: rebutan stok; Z: verifikasi ganda
    order_id    INT NOT NULL REFERENCES orders(id),
    material_id INT NOT NULL REFERENCES materials(id)
);
TRUNCATE demo_pesanan;

DO $$
DECLARE
    v_tag    TEXT := to_char(clock_timestamp(), 'HH24MISS');
    v_cust   INT;
    v_prod   INT;
    v_tek    INT;
    v_acc    INT;
    v_fab1   INT;
    v_fab2   INT;
    v_mat1   INT;
    v_mat2   INT;
    v_order  INT;
    v_item   INT;
    v_inv    INT;
    r        RECORD;
BEGIN
    INSERT INTO users(nama, email, password_hash, role) VALUES
        ('DEMO Pelanggan', 'demo-pelanggan@fakelab.test', 'x', 'customer'),
        ('DEMO Admin A',   'demo-admin-a@fakelab.test',   'x', 'admin'),
        ('DEMO Admin B',   'demo-admin-b@fakelab.test',   'x', 'admin')
    ON CONFLICT (email) DO NOTHING;
    SELECT id INTO v_cust FROM users WHERE email = 'demo-pelanggan@fakelab.test';

    SELECT id INTO v_prod FROM products WHERE nama = 'DEMO Kaos';
    IF v_prod IS NULL THEN
        INSERT INTO products(category_id, nama, harga_dasar, aktif)
        VALUES ((SELECT id FROM product_categories WHERE kode = 'tshirt'), 'DEMO Kaos', 50000, false)
        RETURNING id INTO v_prod;
    END IF;
    INSERT INTO print_techniques(nama, aktif) VALUES ('DEMO Teknik', false) ON CONFLICT (nama) DO NOTHING;
    SELECT id INTO v_tek FROM print_techniques WHERE nama = 'DEMO Teknik';
    SELECT id INTO v_acc FROM payment_accounts WHERE aktif ORDER BY urutan LIMIT 1;

    -- Bahan 1: kaos hitam M, stok 10 (X butuh 8, Y butuh 6 → hanya satu yang bisa diproses)
    INSERT INTO fabrics(nama, aktif) VALUES ('DEMO Kain ' || v_tag, false) RETURNING id INTO v_fab1;
    INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size)
    VALUES ('DEMO-' || v_tag || '-M', 'DEMO Kaos Hitam M (' || v_tag || ')', 'bahan_dasar', 'pcs', v_prod, v_fab1, '#000000', 'M')
    RETURNING id INTO v_mat1;
    PERFORM fn_adjust_stock(v_mat1, 10, 'Stok awal demo');

    -- Bahan 2: stok banyak, untuk demo verifikasi ganda (Z)
    INSERT INTO fabrics(nama, aktif) VALUES ('DEMO Kain Z ' || v_tag, false) RETURNING id INTO v_fab2;
    INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size)
    VALUES ('DEMO-' || v_tag || '-Z', 'DEMO Kaos Hitam M stok banyak (' || v_tag || ')', 'bahan_dasar', 'pcs', v_prod, v_fab2, '#000000', 'M')
    RETURNING id INTO v_mat2;
    PERFORM fn_adjust_stock(v_mat2, 100, 'Stok awal demo');

    FOR r IN SELECT * FROM (VALUES ('X', 8, v_fab1, v_mat1, 1),
                                   ('Y', 6, v_fab1, v_mat1, 2),
                                   ('Z', 12, v_fab2, v_mat2, 3)) t(peran, qty, fabric, material, n) LOOP
        INSERT INTO orders(kode, user_id, mode, status, estimasi_total, harga_final,
                           penerima_nama, penerima_telepon, alamat, kota, kode_pos)
        VALUES ('FKL-DMO-' || v_tag || '-' || r.peran, v_cust, 'langsung_bayar', 'menunggu_pembayaran',
                500000 + r.n * 1000 + (random() * 900)::int * 10, NULL,
                'Demo', '08', 'Jl. Demo', 'Malang', '65141')
        RETURNING id INTO v_order;                            -- trigger orders_payment menerbitkan tagihan
        INSERT INTO order_items(order_id, product_id, fabric_id, technique_id, print_size_kode, print_area,
                                warna_kain, unit_price, quantity, subtotal, price_snapshot)
        VALUES (v_order, v_prod, r.fabric, v_tek, 'A4', 'front_chest', '#000000', 25000, r.qty, 25000 * r.qty, '{}')
        RETURNING id INTO v_item;
        INSERT INTO order_item_sizes VALUES (v_item, 'M', r.qty);
        SELECT id INTO v_inv FROM invoices WHERE order_id = v_order AND status = 'terbuka';
        INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)
        VALUES (v_inv, v_acc, 'demo/bukti.png', 'bukti.png', 'image/png');   -- trigger → menunggu_verifikasi
        INSERT INTO demo_pesanan VALUES (r.peran, v_order, r.material);
    END LOOP;
END $$;

-- Admin menekan "Terima" pada bukti milik pesanan X/Y/Z, persis seperti backend:
-- SET LOCAL app.user_id (pelaku) lalu fn_verify_payment dengan nominal yang sesuai tagihan.
CREATE OR REPLACE FUNCTION demo_terima(p_peran CHAR, p_admin CHAR DEFAULT 'A') RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
    v_pay  INT;
    v_nom  INT;
    v_kode TEXT;
BEGIN
    PERFORM set_config('app.user_id',
        (SELECT id FROM users WHERE email = 'demo-admin-' || lower(p_admin) || '@fakelab.test')::text, true);
    SELECT p.id, i.nominal_tagihan, o.kode INTO v_pay, v_nom, v_kode
      FROM demo_pesanan d
      JOIN orders o   ON o.id = d.order_id
      JOIN invoices i ON i.order_id = o.id AND i.tahap = 'penuh'
      JOIN payments p ON p.invoice_id = i.id
     WHERE d.peran = p_peran
     ORDER BY p.id DESC LIMIT 1;
    PERFORM fn_verify_payment(v_pay, v_nom);
    RETURN format('Admin %s menerima bukti %s (Rp%s) → pesanan diproses, bahan direservasi', p_admin, v_kode, v_nom);
END $$;

-- Ringkasan untuk ditampilkan di layar
CREATE OR REPLACE VIEW demo_status AS
SELECT d.peran, o.kode, o.status AS status_pesanan, oi.quantity AS butuh,
       m.kode AS bahan, m.on_hand::int AS on_hand, m.reserved::int AS reserved, (m.on_hand - m.reserved)::int AS tersedia
  FROM demo_pesanan d
  JOIN orders o      ON o.id = d.order_id
  JOIN order_items oi ON oi.order_id = o.id
  JOIN materials m   ON m.id = d.material_id
 ORDER BY d.peran;

-- Tabel kecil untuk demo isolation level
CREATE TABLE IF NOT EXISTS demo_saldo (id INT PRIMARY KEY, saldo INT NOT NULL);
INSERT INTO demo_saldo VALUES (1, 100) ON CONFLICT (id) DO UPDATE SET saldo = 100;
CREATE TABLE IF NOT EXISTS demo_kanal (id INT PRIMARY KEY, nama TEXT NOT NULL, aktif BOOLEAN NOT NULL);
INSERT INTO demo_kanal VALUES (1, 'BCA', true), (2, 'QRIS', true)
ON CONFLICT (id) DO UPDATE SET aktif = true;

COMMIT;

SELECT * FROM demo_status;
