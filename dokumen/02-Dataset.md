# Sumber Dataset — Radar Tren Produk (semua kategori mitra)

Syarat dari tim: **gratis**, **dari Indonesia**, dan **real-time jika memungkinkan**.

## 1. Fakta penting soal "real-time"
Saat ini tidak ada API resmi gratis yang memberi data penjualan dan ulasan marketplace Indonesia (Tokopedia, Shopee, dan lainnya) secara real-time ke pihak luar. API resmi marketplace hanya untuk penjual atas toko mereka sendiri. Karena itu, "real-time" di proyek ini dicapai dengan tiga cara:

| Cara | Seberapa "real-time" | Sumber |
|---|---|---|
| Data transaksi internal FAKELAB (pesanan semua kategori) | **Real-time penuh**: langsung dari database setiap ada pesanan | Tabel `orders`, `order_items` |
| Watchlist mingguan produk baru di marketplace | **Mendekati real-time** (mingguan): snapshot harga, terjual, rating | Pengumpulan sendiri → `market_snapshots` |
| Minat pencarian Google Trends Indonesia | **Harian–mingguan** | Google Trends (geo = Indonesia) → `trend_points` |

Analisis berat (ekstraksi visual + ABSA) tetap dijalankan **batch bulanan** sesuai Dokumen Konsep, agar kuota Gemini gratis cukup.

## 2. Daftar dataset

### D1. Data pasar 9 kategori dari marketplace Indonesia — **WAJIB, dikumpulkan sendiri**
- **Isi:** untuk **setiap kategori mitra** (kaos, polo, kemeja, hoodie, jaket, celana, topi, totebag, tumbler) minimal 25 produk, ideal 40, tersebar di 3 kelas harga (ekonomis, menengah, premium). Per produk: kategori, judul, harga, jumlah terjual, rating, jumlah ulasan, tanggal tayang (jika ada), URL foto utama, deskripsi, dan 20–30 ulasan (campuran bintang 5 dan bintang 1–3, termasuk ulasan berfoto).
- **Sumber:** halaman produk publik Tokopedia/Shopee/Lazada. Kata kunci awal per kategori:

  | Kategori | Kata kunci |
  |---|---|
  | Kaos | `kaos oversize`, `kaos polos premium`, `kaos boxy`, `kaos sablon custom` |
  | Polo | `polo shirt pria`, `kaos kerah lacoste` |
  | Kemeja | `kemeja pdh`, `kemeja flanel`, `kemeja oversize` |
  | Hoodie | `hoodie oversize`, `hoodie zipper`, `hoodie polos fleece` |
  | Jaket | `jaket coach`, `jaket varsity`, `jaket parasut` |
  | Celana | `celana cargo`, `celana chino`, `celana jogger` |
  | Topi | `topi baseball`, `dad hat`, `topi trucker`, `bucket hat` |
  | Totebag | `totebag kanvas`, `totebag resleting` |
  | Tumbler | `tumbler stainless`, `botol minum custom`, `tumbler sedotan` |
- **Biaya:** gratis.
- **Cara pengumpulan (urut dari yang paling aman):**
  1. **Semi-manual (direkomendasikan untuk MVP):** kategori dibagi rata, **3 kategori per anggota** (pembagian di dokumen 03), masing-masing ±75 produk dengan template spreadsheet (§5). Ulasan disalin tanpa nama akun. Kerjakan dalam 2 gelombang: gelombang 1 (kaos, hoodie, topi, totebag, tumbler) sampai 8 Des, gelombang 2 (polo, kemeja, jaket, celana) sampai 12 Des.
  2. **Skrip pengumpul skala kecil:** hanya untuk halaman publik. Wajib cek **Ketentuan Layanan dan `robots.txt` situs pada hari pengambilan**, beri jeda ≥ 3 detik per permintaan, tanpa login, tanpa melewati CAPTCHA atau proteksi anti-bot. Jika situs melarang atau memblokir, **berhenti dan pakai cara 1**.
  3. **Data riwayat internal mitra:** jika mitra punya catatan penjualan atau ulasan dari toko online mereka sendiri, mitra bisa mengekspornya dari Seller Center lalu mengimpornya lewat CSV.
- **Aturan etika (wajib):** jangan simpan nama/username/foto profil pembeli; jangan menyebarkan ulang data mentah (cukup untuk analisis internal dan laporan agregat); catat tanggal pengambilan; gunakan untuk tujuan akademik.
- **Masuk ke tabel:** `market_sources`, `market_products`, `market_reviews`, `market_snapshots`.

### D2. PRDECT-ID — ulasan produk Tokopedia berlabel sentimen dan emosi — **WAJIB untuk evaluasi**
- **Isi:** 5.400 ulasan berbahasa Indonesia dari Tokopedia, 29 kategori produk. Label sentimen (positif/negatif) dan emosi (love, happiness, anger, fear, sadness). Ada kolom harga, rating, jumlah terjual, dan jumlah ulasan.
- **Lisensi:** CC BY 4.0 (wajib sitasi: Sutoyo dkk., *Data in Brief*, 2022).
- **Tautan:** [Mendeley Data](https://data.mendeley.com/datasets/574v66hf2v) · [artikel di PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC9459421/) · mirror [Hugging Face](https://huggingface.co/datasets/ZakyF/PRDECT-ID). Mirror Hugging Face memakai skema label berbeda, jadi **pakai versi Mendeley**.
- **Dipakai untuk:**
  - mengukur akurasi sentimen prompt Gemini pada teks ulasan Indonesia (benchmark sebelum dipakai ke data pasar mitra);
  - sumber contoh gaya bahasa informal dan sarkasme untuk *few-shot* (ambil dari kategori fashion dan perlengkapan rumah tangga yang paling dekat dengan produk mitra; **pisahkan** contoh prompt dari data uji).

### D3. IndoNLU — CASA dan HoASA (aspect-based sentiment bahasa Indonesia) — **disarankan**
- **Isi:** CASA berisi ±1.000 ulasan mobil dengan 6 aspek. HoASA berisi ulasan hotel dengan 10 aspek. Label: positif, negatif, netral (+ positif-negatif di HoASA).
- **Lisensi:** ikuti lisensi di repo (HoASA tercatat CC BY-SA 4.0 di SEACrowd).
- **Tautan:** [GitHub IndoNLP/indonlu](https://github.com/IndoNLP/indonlu) · [Hugging Face indonlp/indonlu](https://huggingface.co/datasets/indonlp/indonlu) · [SEACrowd/hoasa](https://huggingface.co/datasets/SEACrowd/hoasa)
- **Dipakai untuk:** acuan format label ABSA (satu ulasan → banyak aspek, masing-masing punya sentimen) dan uji cepat apakah prompt ABSA Gemini sudah benar sebelum menangani data pasar mitra. Domainnya bukan topi, jadi angka akurasinya hanya pelengkap.

### D4. Dataset ulasan Tokopedia lain di Mendeley — **opsional, tambahan data uji**
- [Tokopedia E-Commerce Review in Indonesia](https://data.mendeley.com/datasets/7z5b522x3f) dan [Multimodal Tokopedia Review](https://data.mendeley.com/datasets/9zs3cgfhpp) (teks + gambar).
- **Cek lisensi dan kolom di halamannya** sebelum dipakai. Saring hanya kategori fashion/aksesoris jika ada.

### D5. Google Trends (Indonesia) — **disarankan, sumber tren "real-time"**
- **Isi:** indeks minat pencarian 0–100 per minggu/hari, 1–2 kata kunci per kategori (mis. `kaos oversize`, `hoodie`, `jaket varsity`, `celana cargo`, `bucket hat`, `totebag`, `tumbler`). Filter: Indonesia, 12 bulan terakhir, kategori Belanja. Bandingkan maksimal 5 kata kunci per unduhan.
- **Biaya:** gratis.
- **Cara ambil:**
  1. **Paling stabil:** buka [trends.google.com](https://trends.google.com/trends/explore?geo=ID), set geo = Indonesia, unduh CSV (ikon ⤓), lalu impor ke `trend_points`. Lakukan seminggu sekali (5 menit).
  2. **Otomatis (tidak resmi):** pustaka Python `pytrends` dengan `geo='ID'`. Pustaka ini tidak resmi dan sering rusak atau terkena limit. Jika gagal, kembali ke cara 1.
  3. **API resmi Google Trends (alpha):** masih berbasis pendaftaran ([info](https://developers.google.com/search/apis/trends)). Boleh didaftarkan, tetapi jangan diandalkan untuk deadline 20 Desember.
- **Dipakai untuk:** grafik tren di halaman Radar Tren dan konteks narasi ("minat pencarian celana cargo naik 30% dalam 8 minggu"). Data ini **tidak masuk** perhitungan skor permintaan.

### D6. Data internal FAKELAB — **WAJIB, real-time**
- **Isi:** pesanan per kategori: bahan, teknik, warna, jumlah, harga, tanggal.
- **Dipakai untuk:** panel "Penjualan toko sendiri" per kategori di samping data pasar, dan estimasi HPP (P1) dari tabel bahan/teknik/tier.
- **Catatan:** data ini **tidak pernah dikirim ke Gemini**.

### D7. BPS WebAPI — **opsional, konteks makro**
- **Isi:** statistik resmi, misalnya inflasi kelompok pakaian dan alas kaki, atau produksi industri pakaian jadi.
- **Biaya:** gratis, cukup daftar di portal developer [webapi.bps.go.id](https://webapi.bps.go.id/) untuk mendapat key.
- **Frekuensi:** bulanan/tahunan (tidak real-time). Hanya untuk latar belakang laporan; tidak wajib di aplikasi.

## 3. Kebutuhan jumlah data (target MVP)
| Item | Minimum | Ideal |
|---|---|---|
| Kategori | 9 | 9 |
| Produk per kategori | 25 (±8 per kelas harga) | 40 |
| Produk total | 225 | 360 |
| Ulasan per produk | 20 | 30 |
| Ulasan bermakna total | 3.000 | 7.000 |
| Sampel validasi manusia | 15% ulasan berlabel, merata per kategori (±450) | 20% |
| Foto dicek manual (atribut visual) | 5 per kategori (45) | 10 per kategori |
| Kata kunci Google Trends | 9 (1 per kategori) | 18 |

Jika waktu tidak cukup, **jangan kurangi jumlah kategori**. Kurangi ulasan per produk ke 15 dan tandai kategori itu "keyakinan sedang" di laporan.

## 4. Anggaran kuota Gemini (free tier)
Limit free tier sering berubah dan berbeda per model. **Hari pertama, buka AI Studio → Rate limits dan catat RPM/RPD untuk model Flash dan Flash-Lite.** Perkiraan kebutuhan untuk target minimum (225 produk):

| Tugas | Hitungan | Panggilan API |
|---|---|---|
| Vision atribut foto | 225 foto × 1 | 225 |
| Ekstraksi atribut teks (judul + deskripsi) | 225 produk ÷ 10 per panggilan | 23 |
| ABSA ulasan | 4.500 ulasan ÷ 25 per panggilan | 180 |
| Benchmark PRDECT-ID (sampel 500) | 500 ÷ 25 | 20 |
| **Total batch** | | **±450** |

Jika RPD di bawah ±150, sebar pipeline ke 3–4 hari: gelombang 1 diproses 9–12 Des, gelombang 2 diproses 13–16 Des. Vision bisa memakai Flash-Lite jika kuotanya lebih besar. Hasil yang sudah ada di DB tidak diproses ulang (cek `model_version` + `text_hash`).

## 5. Template CSV impor

**`market_products.csv`**
```
source,kategori,sub_jenis,external_ref,url,judul,deskripsi,harga,terjual_total,rating_avg,jumlah_ulasan,tanggal_tayang,image_url,diambil_pada
tokopedia,tshirt,oversize,tp-ts-0001,https://...,Kaos Oversize Cotton Combed 24s,"Bahan cotton combed 24s, sablon plastisol...",85000,1200,4.8,350,2026-09-15,https://...,2026-12-06
shopee,tumbler,botol_olahraga,sp-tb-0001,https://...,Tumbler Stainless 750ml,"Double wall, tutup ulir...",95000,800,4.7,210,,https://...,2026-12-06
```
- `kategori` wajib salah satu kode: `tshirt, polo, kemeja, hoodie, outerwear, pants, headwear, totebag, tumbler`.
- `external_ref` dibuat sendiri (bukan ID toko) agar unik dan anonim. Format: `<sumber>-<kategori singkat>-<nomor>`.
- `terjual_total`: jika marketplace menulis "1rb+ terjual", isi 1000 dan tandai `terjual_perkiraan=true` (kolom opsional).

**`market_reviews.csv`**
```
external_ref,rating,teks,tanggal_ulasan,ada_foto_pembeli
tp-ts-0001,5,"bahannya adem, sablonnya ga retak walau udah dicuci",2026-11-20,true
tp-ts-0001,2,"ukurannya lebih kecil dari size chart",2026-11-02,false
sp-tb-0001,1,"baru seminggu tutupnya bocor",2026-11-10,true
```
- **Tidak ada** kolom nama atau username pembeli.

**`trend_points.csv`** (hasil unduhan Google Trends, sudah dirapikan)
```
keyword,kategori,geo,tanggal,nilai
celana cargo,pants,ID,2026-11-29,64
```

## 6. Struktur folder data
```
ai-service/data/
  raw/          # CSV mentah hasil pengumpulan (MASUK .gitignore)
  external/     # PRDECT-ID, IndoNLU (MASUK .gitignore; tulis cara unduh di README)
  fewshot/      # contoh prompt (boleh di-commit, maksimal 20 contoh)
  eval/         # sampel uji + label manusia (export dari DB)
```

## Sumber
- [PRDECT-ID — Mendeley Data](https://data.mendeley.com/datasets/574v66hf2v), [artikel PMC](https://pmc.ncbi.nlm.nih.gov/articles/PMC9459421/), [mirror Hugging Face](https://huggingface.co/datasets/ZakyF/PRDECT-ID/blob/main/README.md)
- [Tokopedia E-Commerce Review in Indonesia — Mendeley](https://data.mendeley.com/datasets/7z5b522x3f), [Multimodal-Tokopedia Review — Mendeley](https://data.mendeley.com/datasets/9zs3cgfhpp)
- [IndoNLU — Hugging Face](https://huggingface.co/datasets/indonlp/indonlu), [HoASA — SEACrowd](https://huggingface.co/datasets/SEACrowd/hoasa)
- [Google Trends API (alpha)](https://developers.google.com/search/blog/2025/07/trends-api)
- [BPS WebAPI (contoh penggunaan)](https://github.com/ekotwidodo/webapi-bps-study-case)
- [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Kajian etika scraping untuk riset](https://pdf.arxiv.org/abs/2503.06035)
