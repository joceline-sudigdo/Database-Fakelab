-- FAKELAB — Hapus alat bantu demo dua sesi (fungsi, view, tabel demo).
-- Pesanan dan bahan berawalan DEMO tetap ada karena riwayat status dan mutasi stok sengaja tidak bisa dihapus.
DROP VIEW IF EXISTS demo_status;
DROP FUNCTION IF EXISTS demo_terima(CHAR, CHAR);
DROP TABLE IF EXISTS demo_pesanan, demo_saldo, demo_kanal;
