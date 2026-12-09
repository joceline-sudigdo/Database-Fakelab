# ai-service — Radar Tren Produk (FastAPI)

Layanan AI untuk panel admin FAKELAB. Dipanggil oleh server lewat header `X-Internal-Token`.

## Setup (Windows PowerShell)
```powershell
cd ai-service
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
copy .env.example .env   # lalu isi GEMINI_API_KEY dan AI_INTERNAL_TOKEN
```

## Menjalankan
```powershell
uvicorn app.main:app --reload --port 8001   # cek http://localhost:8001/health
pytest                                      # semua tes
```

## Impor + bersihkan data (C2–C3)
Simpan CSV hasil pengumpulan di `data/raw/` (folder ini diabaikan git). Format kolom: `dokumen/02-Dataset.md §5`.
```powershell
python -m pipeline import --products data/raw/market_products.csv --reviews data/raw/market_reviews.csv --out data/clean
```
Hasil di `data/clean/`: produk + ulasan yang sudah anonim, `kelengkapan.csv` (status tiap kategori: target 25 produk × 20 ulasan), `batas_harga.json` (P33/P66 per kategori), `errors.txt` (baris yang ditolak beserta alasannya).

Coba dengan data simulasi:
```powershell
python -m pipeline import --products data/sample/market_products.csv --reviews data/sample/market_reviews.csv --out data/clean
```

## Struktur
| Path | Isi |
|---|---|
| `app/config.py` | Baca `.env` |
| `app/gemini.py` | `generate_json(..., purpose="pipeline"\|"narasi")` — pipeline pakai Flash-Lite (15 RPM/500 RPD), narasi & chat pakai Flash (5 RPM/20 RPD); jeda otomatis sesuai RPM, berhenti sebelum RPD habis, retry hanya untuk 429/5xx |
| `app/main.py` | FastAPI: `/health`, `/internal/ping` (butuh token) |
| `pipeline/importer.py` | C2: validasi kolom/kategori, parsing angka (`Rp85.000`, `1,2rb+`), anonimisasi, `text_hash` |
| `pipeline/cleaning.py` | C3: duplikat, ulasan tanpa makna, kelas harga per kategori, laporan kelengkapan |
| `data/sample/` | Data **simulasi** untuk tes (boleh di-commit) |
