# Pembagian Tugas dan Timeline (4 → 20 Desember 2026)

- **Tim proyek (AI + Web): 3 orang** — Anggota A, B, C.
- **Matkul Database: 4 orang** — A, B, C + **Anggota D (UI/UX)**.
- **Anggota A** adalah orang yang sudah mengerjakan frontend. Isi nama asli di tabel berikut:

| Kode | Nama | Peran utama |
|---|---|---|
| A | ……………… | Frontend, 3D, dan integrasi UI |
| B | ……………… | Backend dan Database |
| C | ……………… | AI dan Data |
| D | ……………… | UI/UX (khusus matkul Database) |

## 1. Prinsip pembagian
1. **Satu orang memegang satu lapisan (vertical owner)**: A → `src/` (web), B → `server/` + database, C → `ai-service/` + data. Folder berbeda berarti hampir tidak ada konflik merge.
2. **Beban jam disamakan** (±73 jam per orang, ±4,5 jam per hari selama 16 hari). Pekerjaan non-koding dibagi rata: pengumpulan data, pelabelan manual, laporan, dan slide.
3. A sudah mulai di FE, jadi porsi FE A dikurangi dan diganti tugas baru (modul Radar Tren + model topi 3D + uji kegunaan).
4. **Kontrak API dikunci Senin 7 Desember** (dari [01-PRD.md §7.3 dan §9](01-PRD.md)). Setelah itu FE dan AI bisa bekerja paralel memakai data contoh (mock JSON) tanpa menunggu backend.

## 2. Rincian tugas per orang

### Anggota A — Frontend, 3D, dan Integrasi UI (±73 jam)
| # | Tugas | Jam | Selesai |
|---|---|---|---|
| A1 | Rapikan `src/services/*`: ganti `mock/db` dengan `fetch` ke `NEXT_PUBLIC_API_BASE_URL` (pola `api.ts`, penanganan error, cookie JWT). Mock tetap bisa diaktifkan lewat flag `NEXT_PUBLIC_USE_MOCK=true`. | 8 | 9 Des |
| A2 | Model topi `public/models/cap.glb` (Blender, atau aset CC0 yang lisensinya dicatat) + kalibrasi zona cetak `cap_front`, `cap_side`, `cap_back`, mengikuti pola kaos dan kemeja. | 6 | 10 Des |
| A3 | Halaman `/admin/radar-tren`: pemilih kategori + status data, formulir kebutuhan, tab Jalur 1/Jalur 2, kartu rekomendasi **yang barisnya dibangun dari `attribute_defs`** (satu komponen untuk 9 kategori), kotak warning, panel bukti. Pertama pakai `mock/recommendation.json` sesuai kontrak. | 12 | 11 Des |
| A4 | Halaman `/ringkasan` (lintas kategori), `/kapasitas` (per kategori), `/data-pasar` (filter kategori + impor CSV), `/pipeline`, `/riwayat` (+ feedback 1–5). | 9 | 13 Des |
| A5 | Halaman `/validasi`: pelabelan manual + tampilan akurasi/kappa. | 5 | 14 Des |
| A6 | Panel chat simulasi revisi. | 4 | 15 Des |
| A7 | Sambungkan storefront dan admin lama ke API: auth, katalog, customizer → keranjang → checkout, unggah bukti, pesanan admin, master data. | 10 | 16 Des |
| A8 | Pengumpulan data pasar kategori **kaos, topi** (gelombang 1, s.d. 8 Des) dan **polo** (gelombang 2, s.d. 12 Des): 25 produk × 20 ulasan per kategori. | 6 | 12 Des |
| A9 | Pelabelan manual ±150 ulasan (anotator 1). | 3 | 15 Des |
| A10 | Uji kegunaan: 5 responden, SUS, catat waktu tugas, perbaiki temuan UI. | 5 | 17 Des |
| A11 | Laporan: bab Antarmuka & 3D + hasil uji kegunaan; slide demo; rekam video demo. | 5 | 19 Des |

### Anggota B — Backend dan Database (±73 jam)
| # | Tugas | Jam | Selesai |
|---|---|---|---|
| B1 | Setup `server/` (Express + TS + Prisma + Zod + Swagger), `.env.example`, skrip `dev/build/test`. | 4 | 5 Des |
| B2 | Jalankan [schema.sql](schema.sql) di PostgreSQL, `prisma db pull`, skrip seed dari `src/mock/data.ts` + akun uji. | 6 | 7 Des |
| B3 | Auth: register/login/logout/me, bcrypt, JWT httpOnly cookie, middleware peran. | 5 | 8 Des |
| B4 | API katalog + `/lookups` + CRUD master (produk, bahan, teknik, ukuran, tier, pengaturan, portofolio). | 8 | 10 Des |
| B5 | Mesin harga `POST /pricing/quote` (port dari `src/utils/pricing.ts`) + **unit test** (qty 1, qty besar, film gratis/berbayar, tier diskon, vendor pabrik, harga katalog berubah setelah checkout). | 6 | 10 Des |
| B6 | Pesanan: checkout (hitung ulang harga + snapshot), kode `FKL-…`, transisi status (tolak transisi ilegal), `SET LOCAL app.user_id` untuk trigger, unggah bukti (Multer) + verifikasi. | 10 | 13 Des |
| B7 | Owner: pengeluaran, laporan (pakai `v_sales_recap`), akun admin, stok + log. | 6 | 14 Des |
| B8 | Endpoint `/api/ai/*`: definisi atribut/aspek per kategori, CRUD kapasitas (+ view `v_capabilities`), proxy ke ai-service (rekomendasi, ringkasan, chat, impor, pipeline, validasi), simpan feedback. | 6 | 14 Des |
| B9 | Pengumpulan data pasar kategori **hoodie, totebag** (gelombang 1, s.d. 8 Des) dan **kemeja** (gelombang 2, s.d. 12 Des): 25 produk × 20 ulasan per kategori. | 6 | 12 Des |
| B10 | Pelabelan manual ±150 ulasan (anotator 2). | 3 | 15 Des |
| B11 | API test (Supertest) untuk alur pesanan end-to-end; README cara menjalankan semua layanan. | 5 | 16 Des |
| B12 | Laporan: bab Arsitektur + Basis Data (ERD, normalisasi, objek DB, contoh query); slide arsitektur. | 8 | 19 Des |

### Anggota C — AI dan Data (±73 jam)
| # | Tugas | Jam | Selesai |
|---|---|---|---|
| C1 | Setup `ai-service/` (FastAPI, psycopg, `google-genai`, Pydantic, pytest); buat kunci Gemini; **catat limit free tier**. | 4 | 5 Des |
| C2 | Skrip impor CSV (validasi kolom + kode kategori, anonimisasi, `text_hash`) + cek kelengkapan data tiap kategori. | 4 | 7 Des |
| C2b | Pengumpulan data pasar kategori **tumbler** (gelombang 1, s.d. 8 Des) dan **jaket, celana** (gelombang 2, s.d. 12 Des): 25 produk × 20 ulasan per kategori. | 6 | 12 Des |
| C3 | Pembersihan: filter ulasan tanpa makna, deteksi duplikat/seragam, penentuan kelas harga (P33/P66) **per kategori**. | 5 | 9 Des |
| C4 | Ekstraksi atribut: prompt Vision dan teks dibangun dari `attribute_defs` kategori → `market_product_attributes`. Uji di 5 foto per kategori. | 8 | 11 Des |
| C5 | ABSA: prompt dengan daftar aspek dari `aspect_defs` kategori + few-shot + contoh sarkasme per kelompok kategori (pakaian, topi, totebag, tumbler) + batch 25 + cek silang bintang → `review_aspects`. | 9 | 12 Des |
| C6 | Benchmark sentimen di PRDECT-ID (500 sampel) + uji format ABSA di CASA/HoASA. | 4 | 13 Des |
| C7 | Mesin skor per kategori × kelas harga: penjualan bulanan, skor permintaan, Wilson, keyakinan, polarisasi, matriks → `spec_aggregates`; pytest dengan angka contoh. | 8 | 13 Des |
| C8 | `/recommend` + `/summary`: susun kandidat per kategori, pisah jalur via `v_capabilities`, narasi Gemini JSON + **penjaga angka** + fallback template, simpan hasil + bukti ≥ 3 produk. | 8 | 15 Des |
| C9 | Chat simulasi, watchlist mingguan (`market_snapshots`), impor Google Trends. | 5 | 16 Des |
| C10 | Pelabelan manual: ambil sampel acak 20% **merata per kategori**, bagi ke A & B, hitung akurasi (keseluruhan + per kategori), kappa, confusion matrix. Ikut melabel ±75 ulasan untuk memecah ketidaksepakatan. | 6 | 16 Des |
| C11 | Laporan: bab Metode AI + Evaluasi Model (akurasi, kappa, benchmark, keterbatasan); slide AI. | 6 | 19 Des |

### Ringkasan beban
| | A | B | C |
|---|---|---|---|
| Koding inti | 54 (A1–A7) | 56 (B1–B8, B11) | 55 (C1–C9 kecuali C2b) |
| Data, pelabelan, evaluasi | 9 (A8, A9) | 9 (B9, B10) | 12 (C2b, C10) |
| Uji kegunaan, laporan, slide | 10 (A10, A11) | 8 (B12) | 6 (C11) |
| **Total** | **73** | **73** | **73** |

Pengumpulan data dibagi **3 kategori per orang**, dalam dua gelombang:
| Gelombang | Batas | A | B | C |
|---|---|---|---|---|
| 1 | Sel 8 Des | kaos, topi | hoodie, totebag | tumbler |
| 2 | Sab 12 Des | polo | kemeja | jaket, celana |

## 3. Pembagian untuk matkul Database (4 orang)
Untuk penilaian matkul Database, setiap orang punya peran dan bagian laporan sendiri. Pekerjaan di atas tetap berlaku; tabel ini menunjukkan sudut pandang database tiap orang plus peran baru UI/UX.

| Peran | Orang | Tanggung jawab di matkul Database | Bagian laporan DB |
|---|---|---|---|
| **Database Designer & Administrator** | B | ERD final, normalisasi (UNF → 1NF → 2NF → 3NF dari struktur mock), DDL, constraint, index, trigger, fungsi, backup/restore (`pg_dump`) | Bab ERD, normalisasi, DDL, objek DB |
| **Data Engineer & Analyst** | C | DML seed, ETL impor CSV, view analitik (`v_product_monthly_sales`, `v_aspect_complaints`), query kompleks (CTE, window function, agregasi FILTER), uji kualitas data | Bab DML, ETL, query analitik + hasilnya |
| **Application Developer** | A | Integrasi aplikasi dengan DB lewat API, query laporan owner dan dashboard, transaksi (checkout = satu transaksi), demo CRUD di aplikasi | Bab implementasi aplikasi + transaksi + bukti CRUD (screenshot) |
| **UI/UX Designer** | **D** | Lihat rincian di bawah | Bab desain antarmuka + CRUD matrix + hasil uji kegunaan |

### Anggota D — UI/UX (±45–50 jam, khusus matkul Database)
| # | Tugas | Jam | Selesai | Penerima hasil |
|---|---|---|---|---|
| D1 | Riset singkat: wawancara 2–3 admin/owner konveksi atau penjual merchandise online (kebutuhan Radar Tren). | 4 | 6 Des | A, C |
| D2 | User flow: pesanan customer + alur admin Radar Tren. | 3 | 6 Des | A |
| D3 | Wireframe low-fi semua halaman Radar Tren (6 halaman, lihat PRD §7.5). | 6 | **7 Des** | A (A3 mulai 7 Des) |
| D4 | Hi-fi Figma Radar Tren + komponen (pemilih kategori, kartu rekomendasi dengan baris atribut dinamis, badge status, kotak warning, tabel bukti, chat), mengikuti palet merah–hitam–putih yang sudah ada. Contohkan kartu untuk kaos, topi, dan tumbler. | 10 | **9 Des** | A |
| D5 | Audit UI storefront/admin yang sudah ada (konsistensi, aksesibilitas, mobile) → daftar perbaikan berprioritas. | 4 | 10 Des | A |
| D6 | **CRUD matrix**: setiap layar × setiap tabel (C/R/U/D), bersama B. Dipakai untuk memeriksa ERD lengkap. | 4 | 11 Des | B |
| D7 | **Kamus data dari sisi form**: setiap field formulir → kolom tabel, tipe, validasi, pesan error. | 4 | 12 Des | A, B |
| D8 | Skrip uji kegunaan (5 tugas), kuesioner SUS (Google Form), rekrut 5 responden. | 4 | 14 Des | A |
| D9 | Memandu uji kegunaan bersama A + rekap SUS dan temuan. | 5 | 17 Des | A |
| D10 | Desain slide presentasi + diagram arsitektur dan ERD versi rapi (dbdiagram.io/Figma). | 5 | 19 Des | semua |

## 4. Timeline harian
Legenda: 🔒 = titik sinkron (wajib hadir, 30 menit, online boleh).

| Tanggal | A (FE) | B (BE + DB) | C (AI + Data) | D (UI/UX, DB) |
|---|---|---|---|---|
| **Jum 4** | 🔒 Kickoff: baca PRD, sepakati pembagian. Siapkan branch | 🔒 Kickoff. Instal PostgreSQL | 🔒 Kickoff. Kunci Gemini, catat limit | 🔒 Kickoff. Baca PRD bagian UI |
| Sab 5 | A8 data gelombang 1 (kaos, topi) | B1 setup server | C1 setup ai-service | D1 wawancara |
| Min 6 | A8 data gelombang 1 | B2 schema + seed, B9 data (hoodie, totebag) | C2 skrip impor, C2b data (tumbler) | D1, D2 user flow |
| **Sen 7** | 🔒 **Kunci kontrak API**. A3 mulai (mock JSON) | 🔒 B2 selesai, Swagger draf | 🔒 C2 | 🔒 D3 wireframe diserahkan |
| Sel 8 | A1 service layer, A3 | B3 auth, B9 data | **Gelombang 1 masuk DB (5 kategori × ≥ 25 produk)** | D4 hi-fi |
| Rab 9 | A1 selesai, A3 | B4 katalog API | C3 pembersihan gelombang 1 | D4 hi-fi diserahkan |
| **Kam 10** | 🔒 Demo internal 1. A2 model topi | 🔒 B4, B5 harga + test | 🔒 C4 ekstraksi atribut | 🔒 D5 audit UI |
| Jum 11 | A3 selesai, A4, A8 data polo | B6 pesanan, B9 data kemeja | C4 selesai, C5 ABSA, C2b data jaket/celana | D6 CRUD matrix |
| Sab 12 | A4; **gelombang 2 masuk DB** | B6; **gelombang 2 masuk DB** | C5 selesai (gelombang 1); **gelombang 2 masuk DB** | D7 kamus data form |
| Min 13 | A4 selesai | B6 selesai | C6 benchmark, C7 skor; **rekomendasi gelombang 1 bisa diuji**; pipeline gelombang 2 mulai | — |
| **Sen 14** | 🔒 Demo internal 2. A5 validasi | 🔒 B7 owner, B8 proxy AI | 🔒 C7 selesai, C8 rekomendasi | 🔒 D8 skrip uji + SUS |
| Sel 15 | A6 chat, A9 label | B10 label, B8 selesai | C8 selesai, kirim sampel label | — |
| Rab 16 | A7 integrasi storefront | B11 API test, README | C9 chat + watchlist + trends, C10 akurasi; **pipeline 9 kategori selesai** | — |
| **Kam 17** | 🔒 Uji end-to-end bersama. A10 uji kegunaan | 🔒 Perbaikan bug | 🔒 Perbaikan + angka evaluasi final | 🔒 D9 uji kegunaan |
| **Jum 18** | **Feature freeze**: perbaikan bug saja | Feature freeze | Feature freeze | D9 rekap SUS |
| Sab 19 | A11 laporan, slide, video | B12 laporan, slide | C11 laporan, slide | D10 slide final |
| **Min 20** | 🔒 **Gladi + kumpulkan** | 🔒 | 🔒 | 🔒 |

## 5. Ketergantungan kritis (jangan sampai telat)
| Kapan | Apa | Dari → ke | Jika telat |
|---|---|---|---|
| 7 Des | Kontrak API + mock JSON | B, C → A | FE tidak bisa paralel |
| 7 Des | Wireframe Radar Tren | D → A | A pakai layout di PRD §11 dulu |
| 8 Des | Data gelombang 1 (5 kategori) di DB | A, B, C → C | Pipeline mundur; kurangi ulasan ke 15/produk, jangan kurangi kategori |
| 12 Des | Data gelombang 2 (4 kategori) di DB | A, B, C → C | Gelombang 2 diproses 14–16 Des dengan Flash-Lite |
| 13 Des | `spec_aggregates` gelombang 1 | C → A, B | Demo pakai data simulasi berlabel (bukan untuk laporan akurasi) |
| 14 Des | Proxy `/api/ai/*` | B → A | A memanggil ai-service langsung sementara (hanya lokal) |
| 15 Des | Sampel label | C → A, B | Evaluasi tidak bisa dihitung |

## 6. Ritme kerja
- **Daily async (setiap hari pukul 21.00)** di grup: *kemarin selesai apa / hari ini apa / ada hambatan apa*.
- **Sinkron 🔒** pada tanggal yang ditandai: demo layar, cek integrasi, geser prioritas.
- **Papan tugas**: GitHub Projects (gratis) atau Trello. Satu kartu = satu kode tugas (A3, B6, …).
- Kalau seseorang terlambat > 1 hari di jalur kritis, tugas P1 miliknya dipindah ke orang lain atau dibuang. **P0 tidak boleh dibuang.**
