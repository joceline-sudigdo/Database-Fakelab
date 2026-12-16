-- =====================================================================
-- FAKELAB — Pengaturan tambahan khusus Supabase
-- Jalankan SEKALI di SQL Editor Supabase, SETELAH database/schema.sql berhasil.
-- Aman dijalankan ulang.
-- =====================================================================

-- 1. Zona waktu WIB, agar nomor INV-YYMM dan laporan kas harian memakai tanggal Indonesia.
--    Berlaku untuk koneksi baru (tab SQL Editor berikutnya dan backend).
ALTER DATABASE postgres SET timezone TO 'Asia/Jakarta';

-- 2. Tutup akses Data API Supabase (role anon dan authenticated).
--    Aplikasi FAKELAB memakai backend Express sendiri, jadi tabel, view, dan fungsi
--    tidak boleh bisa dibaca atau dipanggil langsung lewat anon key dari browser.
REVOKE ALL     ON ALL TABLES    IN SCHEMA public FROM anon, authenticated;
REVOKE ALL     ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated, PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL     ON TABLES    FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL     ON SEQUENCES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, PUBLIC;

-- 3. Row Level Security di semua tabel (tanpa policy = tertutup untuk anon/authenticated).
--    Backend terhubung sebagai pemilik tabel (postgres), jadi tidak terpengaruh.
DO $$
DECLARE
    t RECORD;
BEGIN
    FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
    END LOOP;
END $$;

-- 4. Penjadwal kedaluwarsa tagihan: setiap menit (pengganti node-cron di server).
CREATE EXTENSION IF NOT EXISTS pg_cron;
SELECT cron.schedule('expire-invoices', '* * * * *', 'SELECT fn_expire_invoices()');
