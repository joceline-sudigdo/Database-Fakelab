# Demo Dua Sesi: Konkurensi dan Isolation Level

Panduan demo langsung di depan dosen. Dua jendela psql berperan sebagai dua admin yang bekerja bersamaan.
Jendela ketiga (opsional) memperlihatkan siapa yang sedang menunggu kunci siapa.

Versi otomatis dari semua skenario ini, dengan hasil LULUS/GAGAL, ada di `npm run uji:db` (folder `server`).
Hasilnya tersimpan di [hasil/hasil-uji-db.md](hasil/hasil-uji-db.md).

## 0. Persiapan (sekali, sebelum presentasi)

Pakai PostgreSQL lokal (di laptop ini: `D:\postgresql`, versi 18), **bukan** Supabase produksi.
Data demo disimpan permanen karena mutasi stok tidak bisa dihapus.

```powershell
cd "D:\joceline\binus\sem 3\Database\FAKELAB-final\FAKELAB"
& "D:\postgresql\bin\createdb.exe" -U postgres fakelab_demo
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo -c "ALTER DATABASE fakelab_demo SET timezone TO 'Asia/Jakarta'"
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo -f database/schema.sql
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo -f database/seed_stok.sql
```

Sebelum **setiap** latihan atau demo, siapkan data baru:

```powershell
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo -f database/tests/demo_siapkan.sql
```

Hasil persiapan: pesanan X (butuh 8), Y (butuh 6), dan Z (butuh 12). Ketiganya sudah punya bukti bayar yang
menunggu verifikasi. X dan Y berbagi satu bahan "kaos hitam M" yang stoknya hanya 10.

Buka dua jendela PowerShell, lalu di masing-masing:

```powershell
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo
```

Agar jelas di layar, beri label pada prompt: `\set PROMPT1 'SESI-A=# '` di jendela pertama, dan
`\set PROMPT1 'SESI-B=# '` di jendela kedua.

Jendela ketiga (pengamat), opsional:

```sql
SELECT pid, pg_blocking_pids(pid) AS ditahan_oleh, wait_event_type, wait_event, left(query, 50) AS query
  FROM pg_stat_activity
 WHERE datname = current_database() AND pid <> pg_backend_pid() AND state <> 'idle';
```

`demo_terima(peran, admin)` adalah pembungkus kecil yang melakukan hal yang sama dengan backend saat admin menekan Terima:
`set_config('app.user_id', …, true)` lalu `fn_verify_payment(id_bukti, nominal_tagihan)`.

---

## Demo 1: Dua admin berebut stok bahan terakhir

| # | SESI A | SESI B | Yang terlihat |
|---|---|---|---|
| 1 | `BEGIN;` | | |
| 2 | `SELECT demo_terima('X', 'A');` | | Sukses. Bahan X direservasi, tetapi transaksi belum di-commit |
| 3 | | `BEGIN;` | |
| 4 | | `SELECT demo_terima('Y', 'B');` | **Menggantung**: B menunggu kunci baris bahan yang dipegang A |
| 5 | | | (Pengamat) `ditahan_oleh` milik B berisi pid A, `wait_event_type = Lock` |
| 6 | `COMMIT;` | | |
| 7 | | | B langsung lanjut: `ERROR: STOK_KURANG: … butuh 6, tersedia 2, kurang 4` |
| 8 | | `ROLLBACK;` | |
| 9 | `SELECT * FROM demo_status;` | | X `diproses`, Y tetap `menunggu_verifikasi`, on_hand 10, reserved 8 |

Poin untuk dijelaskan:

- `fn_reserve_order` mengunci baris bahan dengan `SELECT … FOR UPDATE`, **berurutan menurut id** agar tidak deadlock.
- B tidak membaca angka lama. Setelah A commit, B membaca ulang baris terbaru (tersedia 2), lalu menolak.
- Seluruh verifikasi B batal (atomik): tagihan Y tetap terbuka, bukti Y tetap menunggu, dan tidak ada reservasi setengah jadi.
- Jika ada bug yang melewati fungsi ini, `CHECK (reserved <= on_hand)` tetap menolak (lihat uji I6 di hasil otomatis).

## Demo 2: Dua admin menekan "Terima" pada bukti yang sama

| # | SESI A | SESI B | Yang terlihat |
|---|---|---|---|
| 1 | `BEGIN;` | | |
| 2 | `SELECT demo_terima('Z', 'A');` | | Sukses (belum commit) |
| 3 | | `BEGIN;` | |
| 4 | | `SELECT demo_terima('Z', 'B');` | Menggantung pada baris `payments` yang dikunci A |
| 5 | `COMMIT;` | | |
| 6 | | | `ERROR: SUDAH_DIPROSES: pembayaran … sudah diproses` |
| 7 | | `ROLLBACK;` | |
| 8 | `SELECT status, diproses_oleh FROM payments ORDER BY id DESC LIMIT 1;` | | `diterima`, oleh admin A; tagihan hanya lunas sekali |

## Demo 3: Lost update, dan cara mencegahnya

Reset dulu: `UPDATE demo_saldo SET saldo = 100;`

**3a. Tanpa kunci (READ COMMITTED, bawaan PostgreSQL)**: anomali muncul.

| # | SESI A | SESI B |
|---|---|---|
| 1 | `BEGIN;` | `BEGIN;` |
| 2 | `SELECT saldo FROM demo_saldo WHERE id = 1;` → 100 | `SELECT saldo FROM demo_saldo WHERE id = 1;` → 100 |
| 3 | `UPDATE demo_saldo SET saldo = 110 WHERE id = 1;` (100 + 10) | |
| 4 | `COMMIT;` | |
| 5 | | `UPDATE demo_saldo SET saldo = 110 WHERE id = 1;` (100 + 10) |
| 6 | | `COMMIT;` |
| 7 | `SELECT saldo FROM demo_saldo;` → **110**, seharusnya 120 | |

**3b. Dengan `SELECT … FOR UPDATE`** (pola di `fn_verify_payment`, `fn_reserve_order`, `fn_change_term`).
Reset ke 100, lalu ulangi dengan `SELECT saldo FROM demo_saldo WHERE id = 1 FOR UPDATE;` di langkah 2.
B menggantung sampai A commit, lalu membaca **110**, sehingga hasil akhirnya **120**.

**3c. REPEATABLE READ tanpa kunci.** Reset ke 100, lalu mulai dengan `BEGIN ISOLATION LEVEL REPEATABLE READ;` di kedua sesi.
Saat B melakukan UPDATE setelah A commit, muncul `ERROR: could not serialize access due to concurrent update`
(SQLSTATE 40001). Aplikasi wajib mengulang transaksi. Itulah sebabnya FAKELAB memilih READ COMMITTED + `FOR UPDATE`:
tidak perlu retry di setiap aksi, cukup retry untuk deadlock (40P01).

## Demo 4: Write skew, yang hanya bisa dicegah SERIALIZABLE

Aturan bisnis: minimal satu kanal pembayaran harus aktif. Dua owner bersamaan menonaktifkan kanal yang **berbeda**.
Reset dulu: `UPDATE demo_kanal SET aktif = true;`

| # | SESI A | SESI B |
|---|---|---|
| 1 | `BEGIN ISOLATION LEVEL REPEATABLE READ;` | `BEGIN ISOLATION LEVEL REPEATABLE READ;` |
| 2 | `SELECT count(*) FROM demo_kanal WHERE aktif;` → 2 | `SELECT count(*) FROM demo_kanal WHERE aktif;` → 2 |
| 3 | `UPDATE demo_kanal SET aktif = false WHERE id = 1;` | `UPDATE demo_kanal SET aktif = false WHERE id = 2;` |
| 4 | `COMMIT;` | `COMMIT;` |
| 5 | `SELECT count(*) FROM demo_kanal WHERE aktif;` → **0**: aturan dilanggar | |

Ulangi (reset dulu) dengan `BEGIN ISOLATION LEVEL SERIALIZABLE;`. Commit sesi kedua ditolak:
`ERROR: could not serialize access due to read/write dependencies among transactions`, sehingga kanal aktif tetap 1.

Poin untuk dijelaskan: baris yang diubah berbeda, jadi `FOR UPDATE` pada baris tidak membantu. Hanya SERIALIZABLE
(Serializable Snapshot Isolation) yang mendeteksi ketergantungan baca–tulis antar transaksi.

---

## Selesai

```powershell
& "D:\postgresql\bin\psql.exe" -U postgres -d fakelab_demo -f database/tests/demo_hapus.sql
```

Atau hapus seluruh database demo: `& "D:\postgresql\bin\dropdb.exe" -U postgres fakelab_demo`.
