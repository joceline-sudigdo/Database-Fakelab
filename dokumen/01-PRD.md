# PRD — FAKELAB: Web Pemesanan Merchandise Custom + Modul AI "Radar Tren Produk"

| | |
|---|---|
| Versi | 1.1 — 4 Desember 2026 |
| Deadline purwarupa | **Minggu, 20 Desember 2026** |
| Tim inti | Anggota A, Anggota B, Anggota C (+ Anggota D UI/UX khusus matkul Database) |
| Dokumen sumber | Proposal PKM-KC "CustomCraft" (folder `Laporan/`), Dokumen Konsep "Sistem Rekomendasi Desain Topi Berbasis Data E-Commerce" (Google Docs), PRD Website Sablon 3D (`../../PRD_Website_Sablon_3D.docx`), kode FAKELAB saat ini |
| Dokumen terkait | [02-Dataset.md](02-Dataset.md), [03-Pembagian-Tugas-dan-Timeline.md](03-Pembagian-Tugas-dan-Timeline.md), [04-Panduan-Pengerjaan.md](04-Panduan-Pengerjaan.md), [05-ERD.md](05-ERD.md), [schema.sql](schema.sql) |

---

## 1. Ringkasan

FAKELAB adalah website pemesanan sablon dan merchandise custom untuk UMKM konveksi. Pelanggan memilih produk, mengatur desain di mockup 3D, melihat estimasi harga otomatis, lalu memesan. Admin dan owner mengelola pesanan, pembayaran, stok, dan keuangan dari panel admin.

Proyek ini menambah satu modul AI di panel admin: **Radar Tren Produk**. Modul ini membantu admin toko memutuskan desain produk apa yang sebaiknya diproduksi untuk **semua kategori yang dimiliki mitra**: kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, dan tumbler. Dasarnya adalah data pasar e-commerce Indonesia: penjualan per kelas harga, atribut visual dari foto produk, dan keluhan fisik dari ulasan pembeli. Keluarannya berupa kartu spesifikasi desain yang terbagi dua jalur:

1. **Jalur 1, Siap Produksi**: tren yang bisa langsung diikuti karena bahan, teknik sablon/bordir/cetak, aksesori, dan mesinnya sudah dimiliki toko.
2. **Jalur 2, Peluang Pasar**: tren yang layak diikuti, tetapi toko belum punya bahan atau mesinnya. Kartu ini disertai daftar kekurangan (misalnya "butuh bahan heavyweight 20s" atau "butuh mesin laser untuk grafir tumbler").

Prinsip utamanya diambil dari proposal: **angka dihitung oleh kode, bukan ditebak LLM.** Gemini hanya dipakai untuk ekstraksi (foto dan teks → atribut, ulasan → aspek dan sentimen) dan untuk merangkum hasil hitungan menjadi bahasa yang mudah dibaca.

### 1.1 Perubahan dari proposal PKM-KC dan Dokumen Konsep

| Proposal / konsep awal | Keputusan di PRD ini | Alasan |
|---|---|---|
| Chatbot pelanggan mengubah permintaan menjadi spesifikasi (proposal) | **Diganti** dengan modul rekomendasi tren untuk admin. Chatbot pelanggan masuk pengembangan lanjutan. | Penyesuaian arah tim; nilai bisnis lebih jelas untuk mitra. |
| Rekomendasi khusus topi (Dokumen Konsep) | **Diperluas ke 9 kategori milik mitra.** Atribut dan aspek ulasan didefinisikan per kategori sebagai data (`attribute_defs`, `aspect_defs`). | Permintaan tim: AI melayani semua produk mitra. |
| LLM lokal (Ollama + Qwen3 4B) | **Gemini API free tier** (Google AI Studio). Ollama disiapkan sebagai cadangan. | Gratis, mendukung gambar (vision) dan output JSON, tidak butuh GPU. |
| Mesin harga deterministik | **Tetap.** Logika di `src/utils/pricing.ts` dipindah ke backend dan menjadi sumber harga final. | Bisa diaudit, ada snapshot harga. |
| Viewer 3D template (GLB, Three.js) | **Tetap.** Model kaos dan kemeja lengan panjang sudah ada; model topi (`cap.glb`) ditambahkan. | Sesuai proposal. |
| Node.js + Express + PostgreSQL | **Tetap.** Ditambah layanan Python kecil (FastAPI) khusus pipeline AI. | Pengolahan data dan statistik lebih mudah di Python. |
| Jalan di localhost | **Tetap.** | Sesuai ruang lingkup proposal. |

---

## 2. Latar Belakang dan Masalah

**Dari sisi pelanggan** (storefront): memesan merchandise custom butuh komunikasi bolak-balik soal produk, bahan, teknik cetak, harga, dan tampilan. FAKELAB menyatukan semuanya dalam satu alur: katalog → customizer 3D → estimasi harga → keranjang → checkout.

**Dari sisi toko** (modul AI): konveksi biasanya memilih desain stok atau katalog berdasarkan perkiraan, atau meniru produk terlaris di marketplace. Cara ini berisiko:
- produk laris sering hanya unggul karena murah;
- produk laris bisa punya cacat yang baru terlihat di ulasan (kaos menyusut, sablon retak, jahitan totebag lepas, tumbler bocor);
- tren yang menarik kadang tidak bisa dibuat dengan bahan atau mesin yang dimiliki toko.

---

## 3. Tujuan, Non-Tujuan, dan Metrik

### 3.1 Tujuan
| Kode | Tujuan |
|---|---|
| G1 | Storefront berjalan penuh dengan **backend dan database sungguhan** (bukan localStorage): akun, katalog, customizer, keranjang, checkout, unggah bukti bayar, dan status pesanan. |
| G2 | Panel admin/owner terhubung ke database: pesanan, verifikasi bayar, stok, katalog, portofolio, keuangan, dan laporan. |
| G3 | Modul **Radar Tren Produk** menghasilkan rekomendasi dua jalur untuk setiap kategori mitra, beserta bukti data, warning berlevel risiko, dan chat simulasi revisi. |
| G4 | Pipeline data berkala (batch bulanan + watchlist mingguan) dapat dijalankan ulang per kategori atau semua kategori, dan tercatat di database. |
| G5 | Evaluasi terukur: akurasi pelabelan AI dibanding label manusia dan uji kegunaan dengan calon pengguna. |

### 3.2 Non-tujuan (tidak dikerjakan sampai 20 Desember)
- Hosting publik, domain, dan pembayaran otomatis (QRIS atau payment gateway).
- Chatbot pelanggan (rencana CustomCraft awal).
- Generator gambar otomatis. Sistem hanya menghasilkan *prompt* visual yang bisa disalin admin.
- Fine-tuning model.
- Scraping skala besar. Data pasar dibatasi ±25–40 produk per kategori.
- Kategori di luar 9 kategori katalog mitra.

### 3.3 Metrik keberhasilan
| Metrik | Target | Cara ukur |
|---|---|---|
| Alur pesanan end-to-end (daftar → pesan → bayar → verifikasi → selesai) | Lulus 100% skenario uji | Uji manual + API test |
| Mesin harga backend = hitungan manual | 100% kasus unit test lulus | Vitest/Jest |
| Akurasi label ABSA (aspek + sentimen) vs label manusia | **≥ 85%** keseluruhan, dilaporkan juga per kategori | 15–20% sampel acak dilabel manual |
| Akurasi ekstraksi atribut visual (model, warna dasar, posisi desain) | ≥ 80% per atribut | Cek manual 5 foto per kategori (45 foto) |
| Waktu respons rekomendasi (tanpa chat) | ≤ 10 detik | Log backend |
| Kegunaan modul AI | Skor SUS ≥ 68 | 5 responden |
| Relevansi rekomendasi (validasi bisnis) | Rata-rata ≥ 3,5 dari 5 | 5–10 skenario nyata bersama mitra, minimal 3 kategori berbeda |

---

## 4. Pengguna dan Peran

| Peran | Akses | Kebutuhan utama |
|---|---|---|
| Pengunjung | Beranda, katalog, pricelist, portofolio, panduan, kontak, customizer (tanpa simpan) | Melihat produk dan harga |
| Customer | + keranjang, checkout, riwayat pesanan, unggah bukti bayar, profil | Memesan dan memantau status |
| Admin | Panel admin: pesanan, verifikasi bayar, katalog, master data, stok, portofolio, **Radar Tren Produk** | Memproses pesanan; memilih desain produksi |
| Owner | Semua akses admin + keuangan, laporan, rekap penjualan, akun admin, **pengaturan dan pipeline AI** | Keputusan bisnis dan ekspansi |

**Persona modul AI.** "Bu Rina", owner konveksi di Malang dengan 6 penjahit. Mesin yang dimiliki: meja sablon manual, press DTF, bordir 1 kepala, dan UV printer. Bahan yang tersedia mengikuti katalog toko. Ia ingin tahu kaos oversize seperti apa yang laku di kisaran Rp70.000–100.000, totebag apa yang jarang dikeluhkan, dan apakah layak membeli mesin laser untuk grafir tumbler.

---

## 5. Ruang Lingkup dan Prioritas

P0 = wajib ada untuk demo 20 Desember. P1 = dikerjakan jika P0 selesai. P2 = pengembangan lanjutan.

### 5.1 Web (storefront + admin)
| Modul | Fitur | Status UI saat ini | Prioritas backend |
|---|---|---|---|
| Autentikasi | Daftar, login, logout, guard rute per peran | Ada (mock) | **P0** |
| Katalog | Daftar produk, detail, filter kategori, pricelist | Ada (mock) | **P0** |
| Customizer 3D | Pilih produk, bahan, teknik, ukuran cetak, area, warna, unggah artwork, jumlah per ukuran | Ada; GLB kaos dan kemeja sudah ada | **P0** (+ `cap.glb`) |
| Mesin harga | Estimasi di FE; **harga final dihitung di backend** dan disimpan sebagai snapshot | FE saja | **P0** |
| Keranjang dan checkout | Mode "Langsung Bayar" / "Mau Nawar", alamat, catatan | Ada (mock) | **P0** |
| Pembayaran | Unggah bukti transfer; admin terima/tolak dengan alasan | Ada (mock) | **P0** |
| Status pesanan | 8 status + riwayat (timeline) | Ada (mock) | **P0** |
| Admin: pesanan | Daftar, detail, ubah status, isi harga final untuk mode nego | Ada (mock) | **P0** |
| Admin: katalog dan master | CRUD produk, bahan, teknik, ukuran cetak, tier diskon, pengaturan | Ada (mock) | **P0** |
| Admin: stok | Stok, stok minimum, log mutasi | Ada (mock) | P1 |
| Admin: portofolio | CRUD portofolio | Ada (mock) | P1 |
| Owner: keuangan, laporan, rekap | Pengeluaran, laba kotor, rekap per periode | Ada (mock) | P1 |
| Owner: akun admin | CRUD admin, aktif/nonaktif | Ada (mock) | P1 |
| Notifikasi WhatsApp | Tautan `wa.me` dengan template pesan | Sebagian | P2 |

### 5.2 Modul AI "Radar Tren Produk" (baru, di panel admin)
| Fitur | Deskripsi | Prioritas |
|---|---|---|
| Kapasitas produksi per kategori | Bahan dan teknik diambil otomatis dari katalog (`fabrics`, `print_techniques` aktif per kategori). Admin menambah aksesori, mesin, dan bahan di luar katalog (tersedia/tidak). | **P0** |
| Formulir kebutuhan | **Kategori**, rentang harga jual, target pasar, sub-jenis (opsional, mis. kaos oversize, topi dad hat) | **P0** |
| Kartu rekomendasi dua jalur | Spesifikasi sesuai atribut kategori, justifikasi pasar, status matriks, label keyakinan | **P0** |
| Warning berlevel risiko | Tinggi/Sedang, aspek masalah sesuai kategori, % keluhan, saran teknis | **P0** |
| Bukti data | Produk pasar pendukung (minimal 3 produk berbeda), grafik keluhan per aspek | **P0** |
| Ringkasan lintas kategori | Satu tabel: kategori, status data, rekomendasi utama teratas, warning terbesar | P1 |
| Data pasar | Tabel produk dan ulasan per kategori, impor CSV, input manual | **P0** |
| Riwayat pipeline | Daftar run batch/watchlist per kategori: status, jumlah data, panggilan API, error | **P0** |
| Chat simulasi revisi | "Kalau bahannya diganti cotton combed 30s bagaimana?" Jawaban berdasarkan statistik yang sama | P1 |
| Validasi label (human-in-the-loop) | Pelabelan manual sampel acak; akurasi dihitung otomatis per kategori | **P0** |
| Grafik tren pencarian | Google Trends Indonesia per kata kunci kategori | P1 |
| Estimasi HPP per rekomendasi | Pakai tabel harga produk, bahan, dan teknik yang sudah ada | P1 |
| Prompt visual | Teks prompt siap salin untuk generator gambar | P1 |
| Feedback rekomendasi | Admin memberi nilai relevansi 1–5 | **P0** |

### 5.3 Atribut dan aspek per kategori
Atribut dan aspek disimpan sebagai data di `attribute_defs` dan `aspect_defs` (seed di [schema.sql](schema.sql)). Kategori baru cukup ditambah barisnya.

| Kategori | Atribut desain yang diekstrak | Aspek keluhan dari ulasan |
|---|---|---|
| Kaos | model potongan (regular/oversize/boxy/crop), panjang lengan, gramasi, bahan, warna dasar, teknik dekorasi, posisi dan ukuran desain | bahan, ukuran & fit, jahitan, hasil sablon/bordir, warna |
| Polo, Kemeja, Jaket | model potongan, panjang lengan, bahan, warna dasar, teknik dekorasi, posisi dan ukuran desain | sama dengan kaos |
| Hoodie | sama dengan kaos (termasuk gramasi) | sama dengan kaos |
| Celana | model potongan (cargo/chino/jogger), bahan, warna dasar, teknik dekorasi, posisi dan ukuran desain | sama dengan kaos |
| Topi | model (baseball/dad hat/trucker/snapback/bucket), jumlah panel, pengait, bahan, warna dasar, teknik dekorasi, posisi dan ukuran desain | bahan, ukuran & fit, jahitan, hasil bordir/sablon, warna, bentuk |
| Totebag | model tas, ukuran tas, penutup, bahan, warna dasar, teknik dekorasi, posisi dan ukuran desain | bahan, jahitan & kekuatan beban, hasil sablon, ukuran, warna |
| Tumbler | model, kapasitas (ml), finishing, tipe tutup, material, warna dasar, teknik dekorasi, posisi dan ukuran desain | kebocoran, daya tahan suhu, hasil cetak/grafir, material & finishing, ukuran & kapasitas |

Atribut yang dicek ke kapasitas mitra: **bahan**, **teknik dekorasi**, dan **aksesori** (pengait, penutup, tipe tutup). Mesin dicek lewat teknik dekorasi (mis. teknik "laser" butuh mesin laser).

---

## 6. Alur Pengguna

### 6.1 Alur pesanan (customer → admin)
```
Katalog → Customizer 3D → (estimasi harga FE) → Keranjang → Checkout
  ├─ Langsung Bayar → MENUNGGU_PEMBAYARAN → customer unggah bukti → MENUNGGU_VERIFIKASI
  └─ Mau Nawar      → MENUNGGU_KONFIRMASI → admin isi harga final / PERLU_KLARIFIKASI
                      → MENUNGGU_PEMBAYARAN → unggah bukti → MENUNGGU_VERIFIKASI
Admin verifikasi bukti → DIPROSES → DIKIRIM/SIAP_DIAMBIL → SELESAI
(kapan saja sebelum DIPROSES) → DIBATALKAN
```
Setiap perubahan status mencatat satu baris di `order_status_history` (siapa, kapan, catatan).

### 6.2 Alur Radar Tren Produk
**A. Jalur batch (offline), per kategori atau semua kategori**
1. **Akuisisi**: produk dan ulasan setiap kategori masuk ke `market_products` (dengan `category_id`) dan `market_reviews` lewat impor CSV, input manual, atau skrip pengumpul (lihat [02-Dataset.md](02-Dataset.md)).
2. **Pembersihan dan anonimisasi**: nama akun pembeli dibuang; komentar tanpa makna produk ("kurir ramah", "mantap gan") ditandai `is_meaningful = false`; teks duplikat atau seragam tidak wajar ditandai `is_duplicate_suspect`.
3. **Ekstraksi atribut** sesuai daftar `attribute_defs` kategori tersebut:
   - foto etalase → Gemini Vision: atribut bersumber `vision` (model, warna dasar, posisi dan ukuran desain, panjang lengan, jumlah panel). Prompt menyuruh model mengabaikan merek, teks, dan isi desain/logo;
   - judul dan deskripsi → Gemini teks: atribut bersumber `teks` (bahan, gramasi, teknik dekorasi, aksesori, kapasitas, finishing).
4. **ABSA ulasan**: per ulasan bermakna, aspek fisik sesuai `aspect_defs` kategori + sentimen (positif/negatif/netral/ambigu). Keluhan operasional (kurir, packing, salah kirim) dibuang. Prompt memuat contoh sarkasme lokal per kategori. Hasil dicek silang dengan rating bintang.
5. **Agregasi**: kode menghitung skor permintaan, rasio keluhan, Wilson lower bound, label keyakinan, dan polarisasi per **kategori × kelas harga × nilai atribut**, lalu menyimpannya ke `spec_aggregates`.
6. Semua langkah tercatat di `pipeline_runs`.

**B. Jalur aplikasi (real-time)**
1. Admin memilih kategori, mengisi harga min–max, target pasar, dan sub-jenis (opsional). Kapasitas kategori itu diambil otomatis (view `v_capabilities`).
2. Backend membaca `spec_aggregates` untuk kategori dan kelas harga yang cocok, lalu memilih kombinasi atribut terbaik menurut **matriks keputusan** (§7.4).
3. Setiap kandidat dibandingkan dengan kapasitas: semua atribut yang dicek tersedia → **Jalur 1**; ada yang tidak tersedia → **Jalur 2** dengan catatan kekurangan.
4. Gemini merangkum angka-angka tadi menjadi JSON terstruktur (narasi justifikasi, saran teknis, prompt visual). Respons divalidasi skema. Jika Gemini gagal atau kuota habis, narasi dibuat dari template teks sehingga **hasil tetap tampil**.
5. Kartu ditampilkan. Admin bisa membuka chat simulasi dan memberi feedback 1–5.

---

## 7. Kebutuhan Fungsional

### 7.1 Web
| ID | Kebutuhan |
|---|---|
| AUTH-01 | Registrasi customer (nama, email, telepon, kata sandi ≥ 8 karakter). Kata sandi disimpan dengan bcrypt. |
| AUTH-02 | Login menghasilkan JWT (httpOnly cookie). Peran dicek di backend untuk setiap endpoint admin/owner. |
| KAT-01 | Katalog menampilkan produk aktif dengan harga dasar, MOQ, dan estimasi hari produksi. |
| KON-01 | Customizer memuat GLB sesuai `products.model_url`; jika tidak ada, pakai geometri placeholder (sudah ada). |
| KON-02 | Pilihan bahan dan teknik difilter per kategori produk (relasi M:N di DB). |
| HRG-01 | `POST /api/pricing/quote` menghitung harga dengan rumus yang sama dengan `src/utils/pricing.ts`: `unit = harga_dasar + tambahan_bahan + tambahan_teknik + tambahan_ukuran_cetak`; diskon dari tier; biaya film jika qty < `gratis_film_min_qty`. |
| HRG-02 | Saat checkout, backend menghitung ulang semua harga (harga dari FE diabaikan) dan menyimpan snapshot di `order_items.price_snapshot`. |
| ORD-01 | Kode pesanan unik format `FKL-YYMMDD-XXXX`. |
| ORD-02 | Transisi status hanya boleh mengikuti alur §6.1. Transisi lain ditolak dengan 422. |
| PAY-01 | Bukti bayar: JPG/PNG/PDF ≤ 5 MB, disimpan di disk lokal backend (`uploads/`), dicatat di `payment_proofs`. |
| STK-01 | Saat pesanan masuk status DIPROSES, stok produk berkurang dan tercatat di `stock_logs` (trigger DB). |
| FIN-01 | Laporan owner: omzet (pesanan SELESAI), pengeluaran, laba kotor per rentang tanggal. |

### 7.2 Modul AI
| ID | Kebutuhan |
|---|---|
| AI-01 | Kapasitas per kategori = bahan/teknik aktif di katalog + `production_capabilities` (tipe: bahan, teknik_dekorasi, aksesori, mesin; `category_id` kosong = berlaku untuk semua kategori). |
| AI-02 | Impor CSV produk pasar dan ulasan **dengan kolom kategori** (template di [02-Dataset.md §5](02-Dataset.md)). Validasi kolom; baris gagal dilaporkan. |
| AI-03 | Anonimisasi wajib sebelum disimpan: tidak ada kolom nama/username/foto profil pembeli di DB. |
| AI-04 | Ekstraksi hanya mengisi atribut yang terdaftar di `attribute_defs` kategori produk itu. Setiap nilai menyimpan `sumber`, `model_version`, dan `confidence`. |
| AI-05 | ABSA memproses ulasan per kategori secara batch (10–25 ulasan per panggilan) dengan daftar aspek kategori itu. |
| AI-06 | Cek silang rating: sentimen positif + bintang ≤ 2, atau negatif + bintang 5 → tandai `is_sarcasm_suspect` dan beri label `ambigu` kecuali model yakin. |
| AI-07 | Agregasi dihitung kode Python/SQL. LLM **tidak boleh** mengisi angka. Angka di narasi LLM dicek ulang; jika berbeda, narasi ditolak dan dipakai template. |
| AI-08 | Setiap rekomendasi harus didukung **≥ 3 produk pasar berbeda** dari kategori yang sama. Jika kurang, tampilkan "Data Belum Cukup". Kategori dengan < 25 produk pasar ditandai "Data kategori belum cukup". |
| AI-09 | Warning hanya aktif bila jumlah ulasan bermakna ≥ 15 (§7.4). |
| AI-10 | Rekomendasi dipisah ke Jalur 1 dan Jalur 2. Jalur 2 menampilkan kekurangan kapasitas. Batasan toko adalah **label pemisah, bukan pemblokir**. |
| AI-11 | Chat simulasi menerima pertanyaan, mengambil ulang statistik yang relevan dari kategori yang sama, lalu menjawab berdasarkan angka tersebut. Riwayat chat disimpan. |
| AI-12 | Layar validasi menampilkan sampel acak 15–20% ulasan berlabel. Admin memberi label manual. Sistem menghitung akurasi dan Cohen's kappa, keseluruhan dan per kategori. |
| AI-13 | Pipeline bisa dijalankan dari tombol owner atau CLI: `python -m pipeline run --mode full|watchlist [--kategori tshirt]`. |
| AI-14 | Watchlist mingguan: hanya produk baru (tayang < 60 hari). Mencatat snapshot harga, terjual, dan rating ke `market_snapshots`, tanpa memanggil LLM. |

### 7.3 Struktur input dan output (kontrak JSON)
**Input admin** (`POST /api/ai/recommendations`):
```json
{
  "kategori": "tshirt",
  "target_harga_jual": { "min": 70000, "max": 100000 },
  "target_pasar": "Pria & wanita 18–25 tahun, streetwear kasual",
  "sub_jenis": ["oversize", "boxy"]
}
```
Kapasitas tidak dikirim FE; backend mengambilnya dari `v_capabilities` untuk kategori itu lalu menyimpan snapshot-nya di `recommendation_requests.capability_snapshot`.

**Output** (disimpan di `recommendations` + `recommendation_warnings`). Kunci di `spesifikasi` mengikuti `attribute_defs.kode` kategori:
```json
{
  "request_id": 12,
  "kategori": "tshirt",
  "kelas_harga": "menengah",
  "data_status": { "jumlah_produk": 38, "ulasan_bermakna": 820, "update_terakhir": "2026-12-12" },
  "rekomendasi": [
    {
      "jalur": "siap_produksi",
      "peringkat": 1,
      "status_matriks": "rekomendasi_utama",
      "keyakinan": "tinggi",
      "spesifikasi": {
        "model_potongan": "oversize", "panjang_lengan": "pendek", "gramasi": "24s",
        "bahan": "Cotton Combed 24s", "warna_dasar": ["hitam", "putih", "abu"],
        "teknik_dekorasi": "Plastisol", "posisi_desain": "punggung", "ukuran_desain": "besar"
      },
      "justifikasi": {
        "skor_permintaan": 1.38, "rasio_keluhan_persen": 8.1, "wilson_lower_persen": 5.6,
        "produk_pendukung": 7, "poin_disukai": ["bahan adem", "sablon tidak retak"],
        "narasi": "Kaos oversize cotton combed 24s dengan sablon punggung terjual 38% di atas rata-rata kelas menengah..."
      },
      "warning": [],
      "kekurangan_kapasitas": [],
      "estimasi_hpp": 52000,
      "prompt_visual": "Flat lay photo of a black oversized cotton t-shirt with a large back print..."
    },
    {
      "jalur": "peluang_pasar",
      "peringkat": 1,
      "status_matriks": "warning_celah_perbaikan",
      "keyakinan": "sedang",
      "spesifikasi": { "model_potongan": "boxy", "gramasi": "20s", "bahan": "Heavyweight Cotton 20s", "teknik_dekorasi": "DTF Industrial HD" },
      "warning": [
        { "level": "tinggi", "aspek": "ukuran_fit", "persen_keluhan": 19.6,
          "pesan": "20% ulasan bermakna mengeluhkan ukuran lebih kecil dari size chart.",
          "saran": "Cantumkan size chart dalam cm dan tambah 2 cm pada lebar badan pola." }
      ],
      "kekurangan_kapasitas": ["Bahan Heavyweight Cotton 20s belum tersedia"]
    }
  ]
}
```

### 7.4 Logika skor, keyakinan, warning, dan matriks
Semua dihitung kode di `ai-service/scoring/` dan sebagian di view SQL. **Seluruh perbandingan dilakukan di dalam kategori yang sama** (kaos tidak dibandingkan dengan tumbler). Parameter disimpan di tabel `ai_settings` agar bisa diubah tanpa mengubah kode.

**Kelas harga per kategori.** Batas kelas diambil dari persentil harga data pasar kategori itu: P33 dan P66. Contoh kaos: ekonomis < Rp60.000, menengah Rp60.000–110.000, premium > Rp110.000. Rentang harga admin dipetakan ke kelas yang paling banyak beririsan.

**Estimasi penjualan bulanan per produk.**
- Jika ada ≥ 2 snapshot: `(terjual_t2 − terjual_t1) / hari × 30`.
- Jika baru 1 snapshot: `terjual_total / max(1, usia_tayang_bulan)`. Jika usia tayang tidak diketahui, pakai 12 bulan dan tandai `estimasi_kasar`.

**Skor permintaan relatif** (per nilai atribut atau kombinasi, dalam satu kategori dan kelas harga):
`skor = rata2_penjualan_bulanan(grup) / rata2_penjualan_bulanan(semua produk kategori itu di kelas harga yang sama)`.
Permintaan **Tinggi** jika skor ≥ 1,0. Cara ini mencegah produk murah mendominasi.

**Rasio keluhan per aspek fisik:**
`rasio = ulasan_negatif_aspek / ulasan_bermakna_aspek × 100%`

**Wilson score lower bound** (z = 1,96):
```
p̂ = neg / n
wilson_lower = (p̂ + z²/2n − z·√(p̂(1−p̂)/n + z²/4n²)) / (1 + z²/n)
```
Keputusan warning memakai `wilson_lower` (konservatif, sesuai Dokumen Konsep), bukan p̂ mentah. Fungsi ini juga tersedia di SQL: `wilson_lower(neg, n)` di [schema.sql](schema.sql).

**Label keyakinan:**
| Ulasan bermakna (n) | Label | Warning |
|---|---|---|
| < 15 | Data Belum Cukup | Nonaktif |
| 15–49 | Keyakinan Sedang / Indikasi Awal | Aktif, maksimal level Sedang |
| ≥ 50 | Keyakinan Tinggi / Validasi Kuat | Aktif penuh |

**Deteksi polarisasi:** pada satu aspek, jika porsi positif ≥ 35% **dan** porsi negatif ≥ 35%, tandai **"Kualitas Tidak Konsisten / Risiko QC"** dan jangan dirata-ratakan.

**Matriks keputusan** (`keluhan` = Wilson lower bound aspek terburuk):
| Permintaan | Keluhan | Status | Arahan |
|---|---|---|---|
| Tinggi | < 10% | **Rekomendasi Utama** | Siap diproduksi dengan diferensiasi ringan |
| Tinggi | > 15% | **Warning, Celah Perbaikan** | Adopsi desainnya, perbaiki titik keluhan utama |
| Rendah | < 10% | **Niche / Potensial** | Uji dalam jumlah produksi kecil |
| Rendah | > 15% | **Hindari** | Tidak disarankan |
| apa pun | 10–15% | **Pantau** | Zona abu-abu; tampilkan tanpa rekomendasi kuat |

**Level warning:** Tinggi jika `wilson_lower` > 15% dan n ≥ 50; Sedang jika `wilson_lower` 10–15%, atau > 15% dengan n 15–49.

**Penyusunan kandidat.** Data ±25–40 produk per kategori terlalu sedikit untuk menghitung semua kombinasi lengkap. Karena itu:
1. Hitung statistik **per nilai atribut** kategori itu di kelas harga terkait.
2. Bentuk kandidat dari 1–2 nilai terbaik tiap atribut, lalu cari produk pasar yang cocok di ≥ 60% atribut kandidat. Jika < 3 produk, turunkan peringkat.
3. Ambil 3 teratas untuk tiap jalur.

### 7.5 Halaman baru di panel admin
| Rute | Isi | Peran |
|---|---|---|
| `/admin/radar-tren` | Pilih kategori, formulir kebutuhan, hasil dua tab (Siap Produksi / Peluang Pasar), panel chat | admin, owner |
| `/admin/radar-tren/ringkasan` | Ringkasan lintas kategori | admin, owner |
| `/admin/radar-tren/riwayat` | Daftar permintaan rekomendasi + feedback | admin, owner |
| `/admin/radar-tren/kapasitas` | Kapasitas per kategori: bahan/teknik dari katalog (baca saja) + aksesori dan mesin (bisa diubah) | admin, owner |
| `/admin/radar-tren/data-pasar` | Tabel produk pasar per kategori, ulasan, atribut hasil AI, impor CSV | admin, owner |
| `/admin/radar-tren/validasi` | Pelabelan manual sampel + akurasi per kategori | admin, owner |
| `/admin/radar-tren/pipeline` | Jalankan batch/watchlist per kategori, riwayat run, kuota API | owner |

---

## 8. Kebutuhan Non-Fungsional
| Kategori | Kebutuhan |
|---|---|
| Keamanan | bcrypt untuk kata sandi; JWT di httpOnly cookie; validasi input dengan Zod (Node) dan Pydantic (Python); query berparameter; upload dibatasi tipe dan ukuran. |
| Kunci API | `GEMINI_API_KEY` hanya di `.env` layanan Python. Tidak pernah dikirim ke browser atau di-commit. |
| Privasi | Data pelanggan FAKELAB (nama, alamat, artwork) **tidak pernah dikirim ke Gemini**. Gemini hanya menerima data pasar publik yang sudah dianonimkan. Free tier Gemini dapat memakai data untuk peningkatan layanan Google; karena itu aturan ini wajib. |
| Integritas data | AI hanya mengekstrak dan melabeli data nyata, tidak mengarang data pasar. Setiap label menyimpan `model_version`. |
| Hak cipta | Rekomendasi hanya berupa kerangka fisik (model, bahan, warna, teknik, area desain), diambil dari agregasi ≥ 3 produk. Isi desain dan cek orisinalitas tetap tanggung jawab owner/desainer. Disclaimer ditampilkan di setiap kartu. |
| Ketahanan | Jika Gemini error/kuota habis: retry 2× dengan backoff, lalu fallback ke narasi template. Halaman tetap berfungsi. |
| Performa | Rekomendasi ≤ 10 detik; halaman katalog ≤ 2 detik di localhost. |
| Auditabilitas | Snapshot harga di pesanan; snapshot kapasitas di permintaan rekomendasi; log pipeline. |

---

## 9. Arsitektur dan Teknologi

```
┌──────────────────────────┐   REST/JSON   ┌───────────────────────────┐
│  web  (Next.js 14, TS)   │ ────────────▶ │  server (Express, TS)     │
│  storefront + admin      │               │  auth, katalog, harga,    │
│  React Three Fiber (3D)  │ ◀──────────── │  pesanan, admin, proxy AI │
└──────────────────────────┘               └─────┬──────────────┬──────┘
                                                 │ SQL (Prisma) │ HTTP internal
                                                 ▼              ▼
                                   ┌──────────────────┐  ┌────────────────────────┐
                                   │  PostgreSQL 16   │◀─│ ai-service (FastAPI,   │
                                   │  (satu database) │  │ Python 3.11)           │
                                   └──────────────────┘  │ pipeline batch, skor,  │
                                                         │ rekomendasi, chat      │
                                                         └──────────┬─────────────┘
                                                                    │ HTTPS
                                                                    ▼
                                                           Gemini API (free tier)
```

| Lapisan | Teknologi | Catatan |
|---|---|---|
| Frontend | Next.js 14 App Router, TypeScript, Tailwind, shadcn/ui, Zustand, React Hook Form + Zod, React Three Fiber | Sudah ada |
| Backend | Node.js 20, Express, TypeScript, Prisma ORM, Zod, Multer, bcrypt, jsonwebtoken, Swagger UI | Baru, folder `server/` |
| Database | PostgreSQL 16 (lokal, atau Supabase free tier) | DDL di [schema.sql](schema.sql) |
| AI service | Python 3.11, FastAPI, `google-genai`, pandas, psycopg, Pydantic | Baru, folder `ai-service/` |
| LLM | Gemini Flash (model Flash terbaru di free tier; cek di AI Studio) untuk teks + vision, output JSON | Cadangan: Ollama + Qwen3 4B |
| Pengujian | Vitest + Supertest (server), pytest (ai-service), uji manual FE | |
| Dokumentasi API | OpenAPI/Swagger di `/api/docs` | |

### 9.1 Daftar API utama (server Express)
| Method | Endpoint | Peran |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`; GET `/api/auth/me` | publik / login |
| GET | `/api/products`, `/api/products/:id`, `/api/lookups` | publik |
| POST | `/api/pricing/quote` | publik |
| POST | `/api/orders`; GET `/api/orders/mine`, `/api/orders/:kode` | customer |
| POST | `/api/orders/:kode/payment-proof` | customer |
| GET | `/api/admin/orders`; PATCH `/api/admin/orders/:kode/status`, `/api/admin/orders/:kode/final-price` | admin |
| PATCH | `/api/admin/payments/:id/verify` | admin |
| CRUD | `/api/admin/products`, `/fabrics`, `/techniques`, `/print-sizes`, `/tiers`, `/settings`, `/portfolio`, `/stock` | admin |
| CRUD | `/api/owner/expenses`, `/api/owner/admins`; GET `/api/owner/reports?from&to` | owner |
| GET/CRUD | `/api/ai/categories/:kode/definitions` (atribut + aspek), `/api/ai/capabilities?kategori=` | admin |
| POST/GET | `/api/ai/recommendations`, `/api/ai/recommendations/:id`, GET `/api/ai/summary` | admin |
| POST | `/api/ai/recommendations/:id/chat`, `/api/ai/recommendations/:id/feedback` | admin |
| GET/POST | `/api/ai/market/products?kategori=`, `/api/ai/market/import` (CSV) | admin |
| GET/POST | `/api/ai/validation/sample`, `/api/ai/validation/labels`, GET `/api/ai/validation/metrics` | admin |
| POST/GET | `/api/ai/pipeline/run`, `/api/ai/pipeline/runs` | owner |

Endpoint `/api/ai/*` di Express memeriksa peran, lalu meneruskan ke ai-service (`http://localhost:8001`). ai-service tidak diekspos ke browser.

### 9.2 Endpoint internal ai-service (FastAPI)
| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/recommend` | Hitung kandidat dari `spec_aggregates` kategori terkait, pisah jalur, panggil Gemini untuk narasi, simpan hasil |
| GET | `/summary` | Ringkasan lintas kategori dari `spec_aggregates` terbaru |
| POST | `/recommend/{id}/chat` | Jawab pertanyaan simulasi revisi |
| POST | `/pipeline/run` | Jalankan batch `full` atau `watchlist`, per kategori atau semua (async; status di `pipeline_runs`) |
| POST | `/import/csv` | Validasi + anonimisasi + simpan data pasar |
| GET | `/validation/metrics` | Akurasi, kappa, confusion matrix per kategori |
| GET | `/health` | Cek DB + kunci API |

---

## 10. Rancangan Data
ERD, kamus data, dan normalisasi ada di [05-ERD.md](05-ERD.md); DDL PostgreSQL ada di [schema.sql](schema.sql).

- **ERD utama, database website (18 tabel):** `users`, `product_categories`, `products`, `fabrics`, `fabric_categories`, `print_techniques`, `technique_categories`, `print_sizes`, `discount_tiers`, `store_settings`, `orders`, `order_items`, `order_item_sizes`, `order_status_history`, `payment_proofs`, `stock_logs`, `expenses`, `portfolio_items`.
- **Lampiran, modul AI (19 tabel):** `attribute_defs`, `aspect_defs`, `production_capabilities`, `market_sources`, `market_products`, `market_snapshots`, `market_reviews`, `market_product_attributes`, `review_aspects`, `human_labels`, `pipeline_runs`, `spec_aggregates`, `recommendation_requests`, `recommendations`, `recommendation_warnings`, `recommendation_evidence`, `chat_messages`, `trend_points`, `ai_settings`. Modul AI terhubung ke website lewat `product_categories`, `fabrics`, `print_techniques`, dan `users`.
- **Objek DB tambahan:** fungsi `wilson_lower()`, view `v_sales_recap`, `v_product_monthly_sales`, `v_aspect_complaints`, `v_capabilities`, trigger riwayat status dan pengurangan stok.

---

## 11. Desain UI/UX (ringkas)
- Gaya mengikuti storefront saat ini: streetwear, palet merah–hitam–putih, komponen shadcn/ui.
- Halaman Radar Tren dibuka dengan pemilih kategori (ikon 9 kategori) dan status data tiap kategori (jumlah produk, update terakhir).
- Kartu rekomendasi: badge status matriks (hijau Utama, kuning Warning, biru Niche, abu Pantau, merah Hindari) + badge keyakinan + baris atribut. Baris atribut dibangun dinamis dari `attribute_defs`, sehingga satu komponen kartu melayani semua kategori.
- Warning: kotak bergaris tepi merah (Tinggi) atau oranye (Sedang). Isinya aspek, persen keluhan, jumlah ulasan, dan saran.
- Jalur 2: daftar "Yang perlu disiapkan" berupa checklist.
- Setiap angka bisa diklik untuk membuka bukti (produk pendukung dan contoh ulasan yang sudah dianonimkan).
- Disclaimer tetap: *"Rekomendasi adalah alat riset awal berbasis data pasar. Isi desain dan pengecekan orisinalitas tetap tanggung jawab toko."*
- Wireframe dan hi-fi dibuat Anggota D di Figma.

---

## 12. Etika Data dan Evaluasi
| Aspek | Rencana |
|---|---|
| Integritas | AI hanya mengekstrak/melabeli data nyata. Data simulasi (jika terpaksa) ditandai sumber `simulasi` dan tidak dicampur dalam laporan akurasi. |
| Privasi | Anonimisasi saat impor; tidak menyimpan username/foto profil; mengikuti semangat UU No. 27/2022 tentang Pelindungan Data Pribadi. |
| Hak cipta | Agregasi ≥ 3 produk; prompt mengabaikan merek, logo, dan isi desain; output hanya kerangka fisik. |
| Validasi teknis | 15–20% sampel label AI dicek manual oleh 2 anggota (akurasi target ≥ 85%, laporkan Cohen's kappa). Sampel diambil merata per kategori. Benchmark sentimen memakai PRDECT-ID. |
| Validasi bisnis | 5–10 skenario nyata bersama mitra, minimal 3 kategori berbeda; nilai relevansi dan kejelasan warning 1–5. |
| Kegunaan | 5 responden, kuesioner SUS + waktu penyelesaian tugas. |
| Pelaporan | Hasil dilaporkan apa adanya, termasuk kategori yang datanya kurang; tidak ada klaim akurasi sebelum diukur. |

---

## 13. Risiko dan Mitigasi
| Risiko | Dampak | Mitigasi |
|---|---|---|
| 9 kategori membuat data dan kuota Gemini membengkak | Pipeline tidak selesai | Target minimum 25 produk × 20 ulasan per kategori; batch 25 ulasan per panggilan; proses per kategori dalam beberapa hari; kategori prioritas diproses dulu (§14). |
| Kuota Gemini free tier kecil atau berubah | Pipeline macet | Cek limit di AI Studio hari pertama; cache hasil di DB; cadangan Ollama. |
| Data marketplace sulit diambil (anti-bot, ToS) | Dataset kurang | Patuhi ToS/robots.txt, jeda ≥ 3 detik, skala kecil; jalur cadangan: pengumpulan semi-manual + impor CSV. |
| Atribut beda-beda tiap kategori | Kode bercabang dan rawan bug | Atribut dan aspek sebagai data (`attribute_defs`, `aspect_defs`); prompt dan komponen UI dibangun dari definisi itu. |
| Bias foto retouch | Atribut kualitas salah | Vision hanya untuk bentuk, model, warna dasar, area desain; kualitas dinilai dari ulasan. |
| Sarkasme, ambigu, ulasan palsu | Rasio keluhan tercemar | Filter duplikat, label `ambigu`, contoh sarkasme per kategori, cek silang bintang. |
| Sampel kecil | Warning palsu | Wilson lower bound + 3 level keyakinan + flag polarisasi + batas 25 produk per kategori. |
| Data basi | Tren mikro terlewat | Batch bulanan + watchlist mingguan + Google Trends. |
| Kemiripan desain | Masalah hak cipta | Agregasi ≥ 3 produk, output kerangka fisik saja, cek akhir oleh manusia. |
| Waktu 16 hari, 3 orang | Fitur tidak selesai | Prioritas P0/P1 tegas; integrasi tiap 2–3 hari; feature freeze 18 Des. |

---

## 14. Rencana Rilis
| Tanggal | Milestone |
|---|---|
| Jum 4 – Sab 5 Des | Kickoff, PRD final, skema DB final, kontrak API v1, kunci Gemini dibuat, limit dicek |
| Min 6 – Rab 9 Des | **M1 Fondasi**: DB + seed, auth + katalog API, UI admin AI dengan mock; data pasar **gelombang 1** (kaos, hoodie, topi, totebag, tumbler) masuk DB |
| Kam 10 – Sen 14 Des | **M2 Fitur inti**: pesanan + pembayaran API, pipeline ekstraksi + ABSA gelombang 1, skor + rekomendasi, data **gelombang 2** (polo, kemeja, jaket, celana) |
| Sel 15 – Kam 17 Des | **M3 Integrasi**: alur end-to-end, pipeline gelombang 2, chat, validasi label, evaluasi, uji kegunaan |
| Jum 18 Des | **Feature freeze**: perbaikan bug saja |
| Sab 19 Des | Laporan, video demo, slide, dokumentasi |
| **Min 20 Des** | **Pengumpulan** |

Gelombang 1 berisi kategori yang paling beragam bentuknya (pakaian, topi, tas, barang keras), sehingga desain atribut dan prompt teruji lebih awal. Rincian per orang per hari ada di [03-Pembagian-Tugas-dan-Timeline.md](03-Pembagian-Tugas-dan-Timeline.md).

---

## 15. Kriteria Siap Demo
- [ ] `npm run build` (web) dan `npm run build` (server) lulus tanpa error TypeScript.
- [ ] Semua halaman storefront dan admin memakai API, tidak ada lagi `src/mock/` di jalur utama.
- [ ] Skenario uji pesanan end-to-end lulus untuk mode Langsung Bayar dan Mau Nawar.
- [ ] Data pasar ≥ 25 produk per kategori untuk 9 kategori (≥ 225 produk), ≥ 3.000 ulasan bermakna total.
- [ ] Rekomendasi bisa dibuat untuk setiap kategori, menampilkan dua jalur, warning, bukti ≥ 3 produk, dan tetap tampil saat Gemini dimatikan (fallback).
- [ ] Laporan evaluasi: akurasi ABSA (keseluruhan + per kategori), akurasi atribut visual, kappa, SUS, dan skor relevansi.
- [ ] README cara menjalankan ketiga layanan; Swagger dapat dibuka.
- [ ] Tidak ada kunci API atau `.env` di git.

## 16. Pertanyaan Terbuka
1. Siapa mitra konveksi untuk validasi bisnis, dan kapan jadwal uji 5–10 skenario?
2. Apakah dosen mewajibkan DBMS tertentu (PostgreSQL vs MySQL)? DDL ini memakai PostgreSQL sesuai proposal.
3. Apakah laporan matkul AI butuh pembanding model (mis. Gemini vs Qwen3 lokal)? Jika ya, tambahkan 1 hari eksperimen di minggu kedua.
4. Apakah ada kategori yang paling penting bagi mitra? Jika ada, kategori itu diberi target data lebih besar (40 produk).
