-- =====================================================================
-- FAKELAB — Uji cepat database (Supabase SQL Editor atau psql)
-- Jalankan setelah schema.sql dan supabase_setup.sql.
-- Semua data uji DIBATALKAN di akhir (rollback), jadi database tetap bersih.
-- Hasil: satu tabel berisi daftar uji dengan kolom hasil LULUS / GAGAL.
-- Catatan: nomor id (serial) yang terpakai selama uji tidak ikut kembali; itu normal.
-- =====================================================================

CREATE OR REPLACE FUNCTION pg_temp.cek(p_uji TEXT, p_ok BOOLEAN, p_info TEXT DEFAULT '') RETURNS TEXT
LANGUAGE sql AS $$
    SELECT p_uji || '|' || CASE WHEN p_ok THEN 'LULUS' ELSE 'GAGAL' END || '|' || COALESCE(p_info, '')
$$;

-- Menjalankan SQL yang SEHARUSNYA ditolak dengan kode error tertentu
CREATE OR REPLACE FUNCTION pg_temp.cek_error(p_uji TEXT, p_sql TEXT, p_kode TEXT) RETURNS TEXT
LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE p_sql;
    RETURN pg_temp.cek(p_uji, false, 'tidak ditolak');
EXCEPTION WHEN OTHERS THEN
    RETURN pg_temp.cek(p_uji, SQLERRM LIKE p_kode || '%', SQLERRM);
END $$;

CREATE OR REPLACE FUNCTION pg_temp.uji_fakelab() RETURNS TABLE(no INT, uji TEXT, hasil TEXT, keterangan TEXT)
LANGUAGE plpgsql AS $$
DECLARE
    r        TEXT[] := '{}';
    v_n      INT;
    v_txt    TEXT;
    v_cust   INT;
    v_admin  INT;
    v_prod   INT;
    v_fab    INT;
    v_tek    INT;
    v_m      INT;
    v_l      INT;
    v_beli   INT;
    v_order  INT;
    v_item   INT;
    v_inv    invoices;
    v_pay    INT;
    v_qris   INT;
    v_order2 INT;
BEGIN
    -- ---------- Struktur dan pengaturan ----------
    SELECT count(*) INTO v_n FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';
    r := r || pg_temp.cek('29 tabel ada', v_n = 29, v_n || ' tabel');
    SELECT count(*) INTO v_n FROM information_schema.views WHERE table_schema = 'public';
    r := r || pg_temp.cek('9 view ada', v_n = 9, v_n || ' view');
    SELECT count(*) INTO v_n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace
     WHERE s.nspname = 'public' AND p.proname LIKE ANY (ARRAY['fn\_%', 'trg\_%']);
    r := r || pg_temp.cek('33 fungsi ada', v_n = 33, v_n || ' fungsi');
    r := r || pg_temp.cek('Zona waktu Asia/Jakarta', current_setting('TimeZone') = 'Asia/Jakarta',
                          current_setting('TimeZone') || ' (jika GAGAL: buka tab SQL Editor baru lalu jalankan ulang)');
    BEGIN
        EXECUTE 'SELECT count(*) FROM cron.job WHERE jobname = ''expire-invoices'' AND active' INTO v_n;
        r := r || pg_temp.cek('Job pg_cron expire-invoices aktif', v_n = 1, v_n || ' job');
    EXCEPTION WHEN OTHERS THEN
        r := r || pg_temp.cek('Job pg_cron expire-invoices aktif', false, 'pg_cron belum aktif: ' || SQLERRM);
    END;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        r := r || pg_temp.cek('Tabel tertutup untuk anon key',
                              NOT has_table_privilege('anon', 'public.payments', 'SELECT')
                              AND NOT has_table_privilege('anon', 'public.v_order_payment', 'SELECT')
                              AND NOT has_function_privilege('anon', 'public.fn_verify_payment(integer,integer,boolean,text)', 'EXECUTE'), '');
    END IF;

    -- ---------- Skenario pesanan (semua dibatalkan di akhir) ----------
    BEGIN
        INSERT INTO users(nama, email, password_hash, role) VALUES ('Uji Customer', 'uji-cust@fakelab.test', 'x', 'customer') RETURNING id INTO v_cust;
        INSERT INTO users(nama, email, password_hash, role) VALUES ('Uji Admin', 'uji-admin@fakelab.test', 'x', 'admin') RETURNING id INTO v_admin;
        PERFORM set_config('app.user_id', v_admin::text, true);
        INSERT INTO products(category_id, nama, harga_dasar)
             VALUES ((SELECT id FROM product_categories WHERE kode = 'tshirt'), 'UJI Kaos', 50000) RETURNING id INTO v_prod;
        INSERT INTO fabrics(nama) VALUES ('UJI Combed 24s') RETURNING id INTO v_fab;
        INSERT INTO print_techniques(nama) VALUES ('UJI Plastisol') RETURNING id INTO v_tek;
        INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size)
             VALUES ('UJI-KAOS-M', 'UJI Kaos Hitam M', 'bahan_dasar', 'pcs', v_prod, v_fab, '#000000', 'M') RETURNING id INTO v_m;
        INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size)
             VALUES ('UJI-KAOS-L', 'UJI Kaos Hitam L', 'bahan_dasar', 'pcs', v_prod, v_fab, '#000000', 'L') RETURNING id INTO v_l;
        INSERT INTO product_bom VALUES (v_prod, (SELECT id FROM materials WHERE kode = 'PKT-KEMAS-STD'), 1);
        INSERT INTO technique_bom VALUES (v_tek, 'A4', (SELECT id FROM materials WHERE kode = 'TINTA-PLS-HTM'), 15);

        -- Stok awal: kaos M 20, kaos L hanya 10 (pesanan butuh 12), bahan lain cukup
        INSERT INTO material_purchases(pemasok, dibuat_oleh) VALUES ('UJI Toko', v_admin) RETURNING id INTO v_beli;
        INSERT INTO material_purchase_items(purchase_id, material_id, qty, harga_satuan) VALUES
            (v_beli, v_m, 20, 30000), (v_beli, v_l, 10, 30000),
            (v_beli, (SELECT id FROM materials WHERE kode = 'TINTA-PLS-HTM'), 5000, 100),
            (v_beli, (SELECT id FROM materials WHERE kode = 'PLASTIK-OPP'), 100, 500),
            (v_beli, (SELECT id FROM materials WHERE kode = 'LABEL-UKURAN'), 100, 500),
            (v_beli, (SELECT id FROM materials WHERE kode = 'STIKER-LOGO'), 100, 500);
        SELECT count(*) INTO v_n FROM expenses WHERE purchase_id = v_beli;
        r := r || pg_temp.cek('Pembelian bahan → stok + pengeluaran otomatis',
                              v_n = 1 AND (SELECT on_hand FROM materials WHERE id = v_l) = 10, '');

        -- Pesanan 24 kaos (12 M + 12 L), Rp1.512.000
        INSERT INTO orders(kode, user_id, mode, status, estimasi_total, harga_final, penerima_nama, penerima_telepon, alamat, kota, kode_pos)
             VALUES ('FKL-UJI-0001', v_cust, 'langsung_bayar', 'menunggu_pembayaran', 1512000, 1512000, 'Uji', '08', 'Jl', 'Malang', '65141')
             RETURNING id INTO v_order;
        INSERT INTO order_items(order_id, product_id, fabric_id, technique_id, print_size_kode, print_area, warna_kain, unit_price, quantity, subtotal, price_snapshot)
             VALUES (v_order, v_prod, v_fab, v_tek, 'A4', 'front_chest', '#000000', 63000, 24, 1512000, '{}') RETURNING id INTO v_item;
        INSERT INTO order_item_sizes VALUES (v_item, 'M', 12), (v_item, 'L', 12);

        SELECT * INTO v_inv FROM invoices WHERE order_id = v_order AND status = 'terbuka';
        r := r || pg_temp.cek('Tagihan otomatis + kode unik',
                              v_inv.no LIKE 'INV-____-____' AND v_inv.nominal_tagihan BETWEEN 1512000 - 499 AND 1512000 - 1,
                              v_inv.no || ' Rp' || v_inv.nominal_tagihan);

        v_inv := fn_change_term(v_order, 'dp');
        r := r || pg_temp.cek('Ganti termin ke DP 50%', v_inv.tahap = 'dp' AND v_inv.nominal_dasar = 756000, 'Rp' || v_inv.nominal_tagihan);

        -- Kanal QRIS uji (merchant fiktif); ikut dibatalkan bersama data uji lain.
        INSERT INTO payment_accounts(metode, nama, qris_payload, aktif, urutan)
             VALUES ('qris', 'QRIS UJI',
                     '00020101021151440014ID.CO.QRIS.WWW0215ID00000000000000303UMI5204599953033605802ID5911FAKELAB UJI6006MALANG6105651416304'
                     || fn_crc16_ccitt('00020101021151440014ID.CO.QRIS.WWW0215ID00000000000000303UMI5204599953033605802ID5911FAKELAB UJI6006MALANG6105651416304'),
                     true, 99)
          RETURNING id INTO v_qris;
        v_txt := fn_invoice_qris(v_inv.id, v_qris);
        r := r || pg_temp.cek('QRIS dinamis berisi nominal tagihan',
                              v_txt LIKE '%54' || lpad(length(v_inv.nominal_tagihan::text)::text, 2, '0') || v_inv.nominal_tagihan || '%'
                              AND substr(v_txt, 7, 6) = '010212'
                              AND fn_crc16_ccitt(left(v_txt, -4)) = right(v_txt, 4), '');

        INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)
             VALUES (v_inv.id, v_qris, 'uji/a.png', 'a.png', 'image/png') RETURNING id INTO v_pay;
        r := r || pg_temp.cek('Unggah bukti → menunggu_verifikasi',
                              (SELECT status FROM orders WHERE id = v_order) = 'menunggu_verifikasi', '');
        r := r || pg_temp.cek_error('Bukti kedua saat masih menunggu ditolak',
                  format('INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime) VALUES (%s, %s, ''uji/b.png'', ''b.png'', ''image/png'')', v_inv.id, v_qris),
                  'duplicate key');
        r := r || pg_temp.cek_error('Nominal salah ditolak', format('SELECT fn_verify_payment(%s, 700000)', v_pay), 'NOMINAL_TIDAK_SESUAI');
        r := r || pg_temp.cek_error('Stok kaos L kurang → verifikasi batal',
                  format('SELECT fn_verify_payment(%s, %s)', v_pay, v_inv.nominal_tagihan), 'STOK_KURANG');

        INSERT INTO material_purchase_items(purchase_id, material_id, qty, harga_satuan) VALUES (v_beli, v_l, 5, 31000);
        PERFORM fn_verify_payment(v_pay, v_inv.nominal_tagihan);
        r := r || pg_temp.cek('Verifikasi → diproses + bahan direservasi',
                              (SELECT status FROM orders WHERE id = v_order) = 'diproses'
                              AND (SELECT reserved FROM materials WHERE id = v_l) = 12,
                              'reserved kaos L = ' || (SELECT reserved FROM materials WHERE id = v_l));
        r := r || pg_temp.cek_error('Verifikasi ganda ditolak',
                  format('SELECT fn_verify_payment(%s, %s)', v_pay, v_inv.nominal_tagihan), 'SUDAH_DIPROSES');
        r := r || pg_temp.cek_error('Dikirim sebelum lunas ditolak',
                  format('UPDATE orders SET status = ''dikirim'' WHERE id = %s', v_order), 'BELUM_LUNAS');

        SELECT * INTO v_inv FROM invoices WHERE order_id = v_order AND status = 'terbuka';
        r := r || pg_temp.cek('Tagihan pelunasan terbit otomatis', v_inv.tahap = 'pelunasan' AND v_inv.nominal_dasar = 756000,
                              COALESCE(v_inv.no, '-'));
        INSERT INTO payments(invoice_id, account_id, bukti_url, bukti_nama, bukti_mime)
             VALUES (v_inv.id, v_qris, 'uji/c.png', 'c.png', 'image/png') RETURNING id INTO v_pay;
        PERFORM fn_verify_payment(v_pay, v_inv.nominal_tagihan);
        UPDATE orders SET status = 'dikirim' WHERE id = v_order;
        r := r || pg_temp.cek('Lunas → dikirim, stok dipotong',
                              (SELECT on_hand FROM materials WHERE id = v_l) = 3 AND (SELECT reserved FROM materials WHERE id = v_l) = 0,
                              'on_hand kaos L = ' || (SELECT on_hand FROM materials WHERE id = v_l));
        r := r || pg_temp.cek_error('Mutasi stok tidak bisa diubah',
                  'UPDATE stock_movements SET catatan = ''x'' WHERE id = (SELECT max(id) FROM stock_movements)', 'MUTASI_TERKUNCI');
        r := r || pg_temp.cek_error('Refund melebihi uang masuk ditolak',
                  format('INSERT INTO refunds(order_id, jumlah, alasan, tujuan) VALUES (%s, 99999999, ''uji'', ''uji'')', v_order), 'REFUND_MELEBIHI');

        -- Kedaluwarsa otomatis
        INSERT INTO orders(kode, user_id, mode, status, estimasi_total, penerima_nama, penerima_telepon, alamat, kota, kode_pos)
             VALUES ('FKL-UJI-0002', v_cust, 'langsung_bayar', 'menunggu_pembayaran', 300000, 'Uji', '08', 'Jl', 'Malang', '65141')
             RETURNING id INTO v_order2;
        UPDATE invoices SET jatuh_tempo = now() - interval '1 minute' WHERE order_id = v_order2;
        v_n := fn_expire_invoices();
        r := r || pg_temp.cek('Tagihan lewat batas → kedaluwarsa + pesanan batal',
                              v_n >= 1 AND (SELECT status FROM orders WHERE id = v_order2) = 'dibatalkan', v_n || ' tagihan');

        RAISE EXCEPTION 'ROLLBACK_UJI';
    EXCEPTION WHEN OTHERS THEN
        IF SQLERRM <> 'ROLLBACK_UJI' THEN
            r := r || pg_temp.cek('Skenario berjalan sampai akhir', false, 'berhenti karena: ' || SQLERRM);
        END IF;
    END;

    SELECT count(*) INTO v_n FROM orders WHERE kode LIKE 'FKL-UJI-%';
    r := r || pg_temp.cek('Data uji sudah dibersihkan', v_n = 0, '');

    RETURN QUERY
        SELECT x.n::int, split_part(x.v, '|', 1), split_part(x.v, '|', 2), split_part(x.v, '|', 3)
          FROM unnest(r) WITH ORDINALITY AS x(v, n);
END $$;

SELECT * FROM pg_temp.uji_fakelab();
