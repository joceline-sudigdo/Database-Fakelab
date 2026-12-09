# Dokumen Proyek FAKELAB + Radar Tren Produk

Deadline: **Minggu, 20 Desember 2026**. Dokumen dibuat 4 Desember 2026.

| # | Dokumen | Isi | Pembaca utama |
|---|---|---|---|
| 1 | [01-PRD.md](01-PRD.md) | PRD lengkap: web (storefront + admin) **dan** modul AI Radar Tren Produk (semua 9 kategori mitra); perubahan dari proposal; kebutuhan fungsional; logika skor; arsitektur; API; risiko | Semua, dosen |
| 2 | [02-Dataset.md](02-Dataset.md) | Sumber dataset gratis dari Indonesia, cara pengambilan, aturan etika, template CSV, anggaran kuota Gemini | C (utama), A, B |
| 3 | [03-Pembagian-Tugas-dan-Timeline.md](03-Pembagian-Tugas-dan-Timeline.md) | Tugas A/B/C (73 jam masing-masing), peran 4 orang matkul Database (+ UI/UX), timeline harian 4–20 Des | Semua |
| 4 | [04-Panduan-Pengerjaan.md](04-Panduan-Pengerjaan.md) | Setup, struktur repo, alur Git, kontrak, panduan per peran (kode contoh, prompt, rumus), checklist demo | Semua |
| 5 | [05-ERD.md](05-ERD.md) | ERD utama = database website (18 tabel); Lampiran A/B = modul AI (19 tabel). Kardinalitas, kamus data, normalisasi, objek DB, contoh query | B, D, dosen DB |
| 6 | [ERD-website.png](ERD-website.png), [ERD-lampiran-AI.png](ERD-lampiran-AI.png) | Gambar ERD resolusi tinggi untuk ditempel ke laporan / Google Docs | B, D |
| 7 | [ERD.html](ERD.html) | ERD siap lihat/cetak di browser (offline). Klik diagram untuk zoom | Semua |
| 8 | [erd.dbml](erd.dbml) | ERD untuk [dbdiagram.io](https://dbdiagram.io) → Export PNG/PDF untuk laporan | B, D |
| 9 | [schema.sql](schema.sql) | DDL PostgreSQL 16: Bagian 1 website (18 tabel, 1 view, trigger status dan stok) + Bagian 2 lampiran AI (19 tabel, fungsi `wilson_lower`, 3 view); total 37 tabel, data awal | B |

**Versi Google Docs:** semua dokumen di atas juga ada di [Google Docs ini](https://docs.google.com/document/d/1YRsjMlDZTGT6PEUsnAJ4byDLBxBMHYhBIsxfVdl-w90/edit), satu tab per dokumen. Gambar ERD, ERD.html, dan erd.dbml hanya ada di folder ini.

**Urutan baca untuk anggota baru:** 01 §1 → 03 → 04 §1–4 → bagian peran sendiri di 04.

**Sumber yang dipakai:** proposal PKM-KC (`../Laporan/`), Dokumen Konsep "Sistem Rekomendasi Desain Topi Berbasis Data E-Commerce" (Google Docs), PRD Website Sablon 3D (`../../PRD_Website_Sablon_3D.docx`), dan kode FAKELAB pada commit `000295f`.
