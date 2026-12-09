# Panduan Pengerjaan — FAKELAB + Radar Tren Produk

Panduan langkah demi langkah untuk A (FE), B (BE + DB), C (AI + Data), dan D (UI/UX). Baca **§1–§4 bersama**, lalu bagian peran masing-masing.

---

## 1. Persiapan (semua anggota, Jumat 4 Desember)

### 1.1 Perangkat lunak
| Alat | Versi | Untuk |
|---|---|---|
| Node.js | 20 LTS | web + server |
| Python | 3.11 | ai-service |
| PostgreSQL | 16 (+ pgAdmin atau DBeaver) | database |
| Git + GitHub | — | repo bersama |
| VS Code + ekstensi: ESLint, Prettier, Prisma, Python, *Markdown Preview Mermaid Support* | — | editor |
| Blender 4.x | (A saja) | model 3D topi |
| Figma (akun edukasi gratis) | (D saja) | desain |

Jika memasang PostgreSQL lokal merepotkan, buat satu proyek **Supabase free tier** dan bagikan connection string lewat pesan pribadi (jangan di-commit).

### 1.2 Struktur repo (monorepo)
Next.js tetap di root seperti sekarang. Tambahkan dua folder:
```
FAKELAB/
├─ src/                 # web Next.js (A)
├─ public/models/       # GLB (A)
├─ server/              # Express + Prisma (B)
│  ├─ src/{routes,controllers,services,middleware,lib}/
│  ├─ prisma/schema.prisma
│  ├─ tests/
│  └─ package.json, tsconfig.json, .env.example
├─ ai-service/          # FastAPI (C)
│  ├─ app/{main.py,db.py,gemini.py,schemas.py}
│  ├─ pipeline/{importer.py,cleaning.py,extract.py,absa.py,watchlist.py,trends.py,__main__.py}
│  ├─ scoring/{stats.py,aggregate.py,recommend.py}
│  ├─ prompts/{vision.md,text_attr.md,absa.md,summary.md,chat.md}
│  ├─ data/{raw,external,fewshot,eval}/
│  ├─ tests/
│  └─ requirements.txt, .env.example
├─ dokumen/             # semua dokumen ini
└─ Laporan/
```
**Penting:** tambahkan `"server", "ai-service"` ke `exclude` di `tsconfig.json` root agar `npm run build` milik Next tidak ikut memeriksa kode server.

Tambahkan ke `.gitignore`:
```
server/node_modules
server/dist
server/uploads
server/.env
ai-service/.venv
ai-service/.env
ai-service/data/raw
ai-service/data/external
__pycache__/
```

### 1.3 Variabel lingkungan
| File | Isi |
|---|---|
| `.env` (web) | `NEXT_PUBLIC_API_BASE_URL=http://localhost:8000/api`, `NEXT_PUBLIC_USE_MOCK=false`, `NEXT_PUBLIC_WHATSAPP_NUMBER=62…` |
| `server/.env` | `DATABASE_URL=postgresql://postgres:***@localhost:5432/fakelab`, `JWT_SECRET=<acak 32+ karakter>`, `PORT=8000`, `AI_SERVICE_URL=http://localhost:8001`, `CORS_ORIGIN=http://localhost:3000` |
| `ai-service/.env` | `DATABASE_URL=…` (sama), `GEMINI_API_KEY=…`, `GEMINI_MODEL=gemini-2.5-flash` (ganti sesuai model Flash yang tersedia di AI Studio), `AI_INTERNAL_TOKEN=<acak>` |

`server` mengirim header `X-Internal-Token: <AI_INTERNAL_TOKEN>` ke ai-service, dan ai-service menolak permintaan tanpa header itu.

### 1.4 Menjalankan semuanya (3 terminal)
```powershell
# terminal 1 — database (sekali saja)
createdb -U postgres fakelab
psql -U postgres -d fakelab -f dokumen/schema.sql
```
```powershell
# terminal 1 — server
cd server; npm install; npx prisma db pull; npx prisma generate; npm run seed; npm run dev   # http://localhost:8000/api/docs
```
```powershell
# terminal 2 — ai-service
cd ai-service; python -m venv .venv; .venv\Scripts\Activate.ps1; pip install -r requirements.txt; uvicorn app.main:app --reload --port 8001
```
```powershell
# terminal 3 — web
npm install; npm run dev   # http://localhost:3000
```

---

## 2. Alur kerja Git
- `main` hanya diisi lewat Pull Request. Setiap PR **di-review 1 anggota lain** (A↔B↔C bergiliran).
- Nama branch: `feat/<kode-tugas>-<ringkas>`, misalnya `feat/A3-radar-tren-ui`, `feat/B6-orders-api`, `feat/C5-absa`.
- Commit pakai format *conventional*: `feat(server): endpoint checkout`, `fix(web): validasi qty`, `docs: update ERD`.
- PR kecil (< 400 baris) dan sering, minimal 1 PR per orang per hari.
- **Jangan pernah commit** `.env`, kunci API, data mentah ulasan, atau `uploads/`.
- Perubahan `dokumen/schema.sql` **hanya oleh B**. Anggota lain mengusulkan perubahan lewat issue atau komentar PR.

## 3. Kontrak bersama
- **Format respons API:** sukses `{"data": …}`; gagal `{"error": {"code": "VALIDATION_ERROR", "message": "…", "details": [...]}}` dengan status 400/401/403/404/409/422/500.
- **Uang:** integer rupiah (tanpa desimal). **Waktu:** ISO 8601 UTC; FE menampilkan dalam WIB.
- **Nama field JSON:** `snake_case` (sama dengan DB). FE memetakan ke `camelCase` di `src/services/` jika perlu.
- **Kontrak Radar Tren:** contoh input/output di [01-PRD.md §7.3](01-PRD.md). Simpan contoh itu sebagai `src/mock/recommendation.json` (A) dan `ai-service/tests/fixtures/recommendation.json` (C), agar kedua sisi menguji bentuk yang sama.

## 4. Definition of Done (per tugas)
- [ ] Jalan di laptop sendiri **dan** laptop satu anggota lain.
- [ ] Ada test (unit/API) untuk logika penting, atau langkah uji manual tertulis di deskripsi PR.
- [ ] Tidak ada error TypeScript/lint; Python lulus `pytest`.
- [ ] Dokumentasi diperbarui (Swagger, README, atau dokumen ini).
- [ ] Sudah di-review dan di-merge ke `main`.

---

## 5. Panduan Anggota A — Frontend & 3D

### 5.1 Ganti mock dengan API (A1)
1. Buat `src/services/http.ts`: wrapper `fetch(API_BASE + path, { credentials: 'include' })` yang membaca `{data}` / `{error}` dan melempar `ApiError` (sudah ada di `services/api.ts`).
2. Setiap file `*.service.ts` diberi percabangan: `if (USE_MOCK) return <kode lama>; return http.get(...)`. Halaman tidak perlu diubah karena semua akses data sudah lewat `services/`.
3. Auth: hapus penyimpanan password di `authStore`; simpan `user` hasil `/auth/me` saja. Guard `RequireRole` tetap ada, tetapi keamanan sebenarnya di backend.

### 5.2 Model topi (A2)
- Buat atau ambil topi 6 panel di Blender. Beri nama material `CapBody`, `CapVisor`, `LogoSurface` (sesuai proposal). Periksa UV `LogoSurface` agar logo tidak terdistorsi.
- Ekspor GLB (Draco opsional) ke `public/models/cap.glb`, maksimal ±2 MB.
- Tambah zona cetak `cap_front`, `cap_side`, `cap_back` dengan pola yang sama seperti kalibrasi kaos/kemeja di commit `f89b37a` dan `000295f`.
- Jika memakai aset luar, catat sumber dan lisensinya di `public/models/README.md`.

### 5.3 Modul Radar Tren (A3–A6)
Struktur yang disarankan:
```
src/app/(dashboard)/admin/radar-tren/{page.tsx, riwayat/, kapasitas/, data-pasar/, validasi/, pipeline/}
src/views/admin/radar/{RadarPage.tsx, CapabilitiesPage.tsx, MarketDataPage.tsx, ValidationPage.tsx, PipelinePage.tsx, HistoryPage.tsx}
src/components/radar/{RequirementForm.tsx, PathTabs.tsx, RecommendationCard.tsx, StatusBadge.tsx,
                      ConfidenceBadge.tsx, WarningBox.tsx, EvidenceDrawer.tsx, CapabilityGapList.tsx,
                      ChatPanel.tsx, TrendChart.tsx}
src/services/radar.service.ts
src/types/radar.ts            # tipe sesuai kontrak §7.3 PRD
```
- Tambahkan menu "Radar Tren" di `DashboardLayout` untuk peran admin dan owner. "Pipeline" hanya untuk owner.
- Formulir: React Hook Form + Zod (`harga_min > 0`, `harga_max ≥ harga_min`, kategori wajib dipilih; daftar sub-jenis diambil dari `attribute_defs.nilai_contoh` atribut `model_potongan`).
- Status loading rekomendasi bisa sampai ±10 detik: tampilkan skeleton + teks "Menghitung statistik pasar…".
- Jika `llm_used = false`, tampilkan badge kecil "Narasi otomatis (AI tidak tersedia)".
- Tampilkan disclaimer di bawah setiap kartu (teks di PRD §11).
- Grafik (bar keluhan per aspek, garis Google Trends): pakai `components/common/BarChart.tsx` yang sudah ada, atau tambah `recharts`.

### 5.4 Uji kegunaan (A10, bersama D)
5 tugas: (1) daftar & pesan 24 kaos, (2) unggah bukti bayar, (3) admin memverifikasi dan memproses pesanan, (4) admin mengisi kapasitas lalu meminta rekomendasi kaos oversize Rp70–100 ribu dan tumbler Rp60–100 ribu, (5) admin menjelaskan arti satu warning. Catat waktu dan kesalahan, lalu isi SUS.

---

## 6. Panduan Anggota B — Backend & Database

### 6.1 Setup (B1–B2)
```powershell
mkdir server; cd server; npm init -y
npm i express cors cookie-parser zod bcrypt jsonwebtoken multer @prisma/client swagger-ui-express
npm i -D typescript tsx @types/express @types/cors @types/cookie-parser @types/bcrypt @types/jsonwebtoken @types/multer @types/swagger-ui-express prisma vitest supertest @types/supertest
npx tsc --init; npx prisma init
```
- Database dibuat dari **`dokumen/schema.sql`** (sumber kebenaran, karena berisi trigger, view, dan fungsi). Setelah itu `npx prisma db pull` untuk menghasilkan model Prisma. **Jangan** pakai `prisma migrate` untuk mengubah skema; ubah `schema.sql`, lalu jalankan ulang di DB kosong.
- Seed (`server/prisma/seed.ts`): impor array dari `src/mock/data.ts` (produk, bahan + kategori M:N, teknik + kategori M:N, ukuran, tier, pengaturan, portofolio) + 3 akun uji dengan password di-hash.

### 6.2 Pola kode
```
routes/orders.routes.ts  → validasi Zod → controllers/orders.controller.ts → services/orders.service.ts → prisma
middleware/auth.ts       → requireAuth, requireRole('admin','owner')
lib/pricing.ts           → port 1:1 dari src/utils/pricing.ts (+ test)
lib/orderCode.ts         → FKL-YYMMDD-XXXX
```

### 6.3 Checkout dan status (B6) — wajib dalam satu transaksi
```ts
await prisma.$transaction(async (tx) => {
  await tx.$executeRaw`SELECT set_config('app.user_id', ${String(user.id)}, true)`
  // 1. ambil harga dari DB (abaikan harga kiriman FE)  2. hitung pricing  3. insert orders
  // 4. insert order_items (+ price_snapshot JSON)       5. insert order_item_sizes
})
```
Untuk ubah status, isi juga `set_config('app.status_note', catatan, true)` sebelum `UPDATE orders SET status = …`. Trigger akan mencatat riwayat dan mengurangi stok otomatis.

Tabel transisi status yang sah:
| Dari | Ke |
|---|---|
| pending | perlu_klarifikasi, menunggu_pembayaran, dibatalkan |
| perlu_klarifikasi | pending, menunggu_pembayaran, dibatalkan |
| menunggu_pembayaran | menunggu_verifikasi, dibatalkan |
| menunggu_verifikasi | diproses (bukti diterima), menunggu_pembayaran (bukti ditolak), dibatalkan |
| diproses | dikirim, dibatalkan |
| dikirim | selesai |

Mode **Langsung Bayar** langsung dibuat dengan status `menunggu_pembayaran`. Mode **Mau Nawar** dibuat dengan status `pending`.

### 6.4 Proxy AI (B8)
```ts
router.post('/ai/recommendations', requireRole('admin','owner'), async (req, res) => {
  const body = RecommendationInput.parse(req.body)
  const r = await fetch(`${AI}/recommend`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Internal-Token': TOKEN },
    body: JSON.stringify({ ...body, requested_by: req.user.id }) })
  res.status(r.status).json(await r.json())
})
```
Timeout 30 detik. Jika ai-service mati, balas 503 dengan pesan yang ramah.

### 6.5 Test wajib (B5, B11)
- `pricing.test.ts`: minimal 8 kasus (lihat B5 di dokumen pembagian tugas).
- `orders.e2e.test.ts`: register → login → checkout → unggah bukti → admin verifikasi → diproses (cek stok berkurang) → dikirim → selesai; transisi ilegal ditolak 422; customer lain tidak bisa melihat pesanan orang lain (403).

---

## 7. Panduan Anggota C — AI & Data

### 7.1 Setup (C1)
`requirements.txt`:
```
fastapi
uvicorn[standard]
psycopg[binary]
pydantic>=2
google-genai
pandas
python-dotenv
pytrends
pytest
```
- Buat kunci di [aistudio.google.com](https://aistudio.google.com) → *Get API key*. Buka halaman rate limit dan **catat RPM/RPD model Flash dan Flash-Lite di grup**.
- `app/gemini.py`: satu fungsi `generate_json(prompt, schema, images=None)` dengan retry 2× (backoff 2 s, 8 s), penghitung `api_calls`, dan log ke `pipeline_runs`.

```python
from google import genai
from google.genai import types

client = genai.Client(api_key=os.environ["GEMINI_API_KEY"])

def generate_json(prompt: str, schema: type[BaseModel], images: list[bytes] | None = None):
    parts = [types.Part.from_bytes(data=b, mime_type="image/jpeg") for b in (images or [])] + [prompt]
    resp = client.models.generate_content(
        model=os.environ["GEMINI_MODEL"],
        contents=parts,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=schema,
            temperature=0.1,
        ),
    )
    return schema.model_validate_json(resp.text)
```

### 7.2 Impor dan pembersihan (C2–C3)
1. Baca CSV (template di [02-Dataset.md §5](02-Dataset.md)). Tolak baris tanpa `harga` atau `teks`.
2. Anonimisasi: hapus pola `@username`, nomor HP (`(\+62|08)\d{8,11}`), email, dan nama toko di teks ulasan.
3. `text_hash = sha256(lower(strip(hapus_tanda_baca(teks))))`. Duplikat dalam produk yang sama → simpan sekali. Duplikat lintas produk ≥ 3 kali → `is_duplicate_suspect = true`.
4. Ulasan tanpa makna: jika setelah membuang kata-kata operasional (`kurir|pengiriman|packing|seller|respon|cepat sampai|mantap|ok|sesuai pesanan`) tersisa < 3 kata, beri `is_meaningful = false`. Sisanya ditentukan ABSA (ulasan tanpa aspek fisik → `false`).
5. Kelas harga: `P33, P66 = df.harga.quantile([.33, .66])` → ekonomis/menengah/premium. Simpan batas ini di `ai_settings`.

### 7.3 Prompt (C4–C5)
Simpan di `ai-service/prompts/`. Ringkasannya:

Prompt **tidak ditulis per kategori**. Isinya dibangun otomatis dari `attribute_defs` dan `aspect_defs` kategori produk yang sedang diproses, sehingga satu template melayani 9 kategori.

```python
def build_vision_prompt(cat, attrs):          # attrs = attribute_defs kategori, sumber = 'vision'
    lines = [f"- {a.kode}: {a.label}. Pilihan: {'|'.join(a.nilai_contoh) or 'bebas'}" for a in attrs]
    return VISION_TEMPLATE.format(kategori=cat.nama, daftar_atribut="\n".join(lines))
```

**`vision.md`** (1 foto per panggilan)
```
Kamu analis produk {kategori}. Dari foto, isi HANYA atribut yang terlihat jelas.
ABAIKAN merek, teks, dan isi gambar desain/logo. Jangan menilai bahan atau kualitas.
Jika tidak yakin, isi null. Kembalikan JSON {kode_atribut: nilai} + confidence 0–1.
Atribut:
{daftar_atribut}
```
Contoh hasil `daftar_atribut` untuk tumbler: `model_potongan: Model tumbler. Pilihan: tutup_flip|sedotan|botol_olahraga|travel_mug`, `warna_dasar`, `posisi_desain`, `ukuran_desain`.

**`text_attr.md`** (10 produk per panggilan): sama, tetapi memakai atribut bersumber `teks` (bahan, gramasi, teknik dekorasi, aksesori, kapasitas, finishing) dari judul + deskripsi.

**`absa.md`** (batch 25 ulasan dari **satu kategori**; setiap ulasan diberi `id` dan `rating`)
```
Tugas: Aspect-Based Sentiment Analysis ulasan produk {kategori} berbahasa Indonesia
(informal, singkatan, typo).
Aspek FISIK yang dinilai (pakai kode ini saja): {daftar_aspek}
BUANG aspek operasional (kurir, packing, salah kirim, respon penjual), jangan dilabel.
Sentimen: positif | negatif | netral | ambigu (pakai "ambigu" jika ragu).
Perhatikan sarkasme, contoh:
{contoh_sarkasme_kategori}
Kembalikan untuk setiap id: daftar {aspek, sentimen, bukti(≤ 12 kata dari teks asli)}.
Jika tidak ada aspek fisik → daftar kosong.
```
Contoh sarkasme disimpan per kelompok kategori di `data/fewshot/sarkasme_<kelompok>.json`:

| Kelompok | Contoh | Label |
|---|---|---|
| Pakaian (kaos, polo, kemeja, hoodie, jaket, celana) | "Bagus banget, sekali cuci sablonnya langsung retak" | hasil_dekorasi: negatif |
| Pakaian | "Size L rasa size M, mantap buat adek saya" | ukuran_fit: negatif |
| Topi | "Pas buat kepala anak SD" (pembeli dewasa) | ukuran_fit: negatif |
| Totebag | "Kuat kok, asal isinya cuma tisu" | jahitan_kekuatan: negatif |
| Tumbler | "Dinginnya awet, awet cuma sejam" | daya_tahan_suhu: negatif |
| Tumbler | "Hebat, tas saya jadi ikut minum" | kebocoran: negatif |

Tambahkan 8–12 contoh *few-shot* per kelompok dari `data/fewshot/` (ambil dari PRDECT-ID atau ulasan yang **tidak** masuk sampel evaluasi).

**Cek silang bintang (kode, bukan LLM):** ada aspek `positif` dan rating ≤ 2, atau aspek `negatif` dan rating 5 tanpa kata pembanding ("tapi", "cuma", "sayang") → `is_sarcasm_suspect = true` dan ubah sentimen menjadi `ambigu`.

**`summary.md`** (rekomendasi)
```
Kamu menulis narasi singkat untuk admin konveksi. GUNAKAN HANYA angka di DATA.
Jangan menambah angka baru. Bahasa Indonesia sederhana, maksimal 3 kalimat per kartu.
DATA: {json kandidat + statistik}
Kembalikan JSON: [{id_kandidat, narasi, poin_disukai[≤3], saran_teknis_per_warning[], prompt_visual}]
```
**Penjaga angka:** ambil semua angka dari `narasi` (regex `\d+[.,]?\d*`). Setiap angka harus ada di DATA (toleransi pembulatan 0,1). Jika ada angka asing, buang narasi LLM dan pakai template:
`"{kategori} {model_potongan} {bahan} terjual {x}% di atas rata-rata kelas {kelas}. Keluhan fisik {y}% dari {n} ulasan."`

### 7.4 Mesin skor (C7) — `scoring/stats.py`
```python
import math

def wilson_lower(neg: int, n: int, z: float = 1.96) -> float | None:
    if n == 0:
        return None
    p = neg / n
    denom = 1 + z * z / n
    centre = p + z * z / (2 * n)
    margin = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return 100 * (centre - margin) / denom          # persen

def confidence(n: int, s) -> str:
    return "data_belum_cukup" if n < s.min_sedang else ("sedang" if n < s.min_tinggi else "tinggi")

def polarized(pos: int, neg: int, n: int, s) -> bool:
    return n > 0 and pos / n * 100 >= s.polarisasi_min and neg / n * 100 >= s.polarisasi_min

def matrix(demand: float, complaint: float | None, s) -> str:
    if complaint is None:
        return "pantau"
    high = demand >= s.permintaan_tinggi
    if complaint < s.keluhan_rendah:
        return "rekomendasi_utama" if high else "niche_potensial"
    if complaint > s.keluhan_tinggi:
        return "warning_celah_perbaikan" if high else "hindari"
    return "pantau"
```
Test minimum (`tests/test_stats.py`): `wilson_lower(9, 60) ≈ 8.10` (sama dengan fungsi SQL), `wilson_lower(0, 0) is None`, ambang 14/15/49/50 ulasan untuk label keyakinan, dan keempat sel matriks + zona 10–15%.

`scoring/aggregate.py`: untuk setiap `kategori × kelas_harga × atribut × nilai`, gabungkan `v_product_monthly_sales` dan `v_aspect_complaints` (sudah ada di DB, jadi cukup `SELECT`), hitung skor, lalu tulis ke `spec_aggregates` dengan `run_id` baru.

### 7.5 Rekomendasi (C8) — `scoring/recommend.py`
1. Ambil `attribute_defs` kategori yang diminta, lalu petakan `harga_min–max` ke kelas harga kategori itu.
2. Untuk tiap atribut kategori itu (mis. kaos: model_potongan, gramasi, bahan, teknik_dekorasi, warna_dasar, posisi_desain), urutkan nilai berdasarkan `(status_matriks prioritas, skor_permintaan desc, wilson_lower asc)`.
3. Bentuk kandidat dari 1–2 nilai teratas tiap atribut (maksimal ±16 kombinasi). Cari produk pasar kategori yang sama yang cocok di ≥ 60% atribut kandidat; buang kandidat dengan < 3 produk.
4. Pisah jalur: setiap atribut yang punya `capability_tipe` (bahan, teknik_dekorasi, aksesori) dicocokkan (case-insensitive) dengan view `v_capabilities` kategori itu yang `tersedia = true`. Semua cocok → `siap_produksi`; selain itu → `peluang_pasar` + `kekurangan_kapasitas`.
5. Ambil 3 teratas per jalur. Bangun warning dari `detail_aspek` (aturan level di PRD §7.4).
6. Panggil Gemini **sekali** untuk semua kartu (`summary.md`), lalu jalankan penjaga angka.
7. Simpan ke `recommendation_requests`, `recommendations`, `recommendation_warnings`, `recommendation_evidence` dalam satu transaksi. Kembalikan JSON sesuai kontrak.

### 7.6 Evaluasi (C6, C10)
- **Sampel:** acak 20% ulasan berlabel, **dibagi rata per kategori** (stratified); setiap ulasan dilabel 2 orang (A dan B). C memecah ketidaksepakatan.
- **Metrik:** akurasi (aspek + sentimen cocok), precision/recall per aspek, Cohen's kappa antar-anotator (`sklearn.metrics.cohen_kappa_score`, tambahkan `scikit-learn` ke requirements), confusion matrix sentimen.
- **PRDECT-ID:** 500 sampel acak, petakan output (aspek mana pun negatif → Negatif) dan bandingkan dengan label sentimen asli. Laporkan sebagai benchmark pembanding, bukan akurasi utama.
- **Atribut visual:** 20–30 foto dicek manual per atribut.
- Simpan hasil di `ai-service/data/eval/hasil_evaluasi.md` dan kutip angkanya di laporan.

### 7.7 Watchlist dan Trends (C9)
- `python -m pipeline run --mode watchlist`: ambil produk `is_watchlist = true` (tayang < 60 hari), catat snapshot baru (dari CSV mingguan atau pengambilan ulang halaman), **tanpa LLM**.
- `python -m pipeline run --mode trends`: coba `pytrends` dengan `geo='ID'`. Jika gagal, baca CSV unduhan manual dari `data/raw/trends/*.csv`.

---

## 8. Panduan Anggota D — UI/UX (matkul Database)
1. **Riset (D1):** 5 pertanyaan wawancara: cara sekarang memilih desain produksi, sumber informasi tren, pengalaman buruk karena salah pilih desain, informasi yang paling dibutuhkan, dan apakah mau melihat tren yang belum bisa diproduksi.
2. **Wireframe → hi-fi (D3–D4):** mulai dari halaman `/admin/radar-tren`. Hierarki kartu: status → spesifikasi → angka utama (skor permintaan, % keluhan, jumlah ulasan) → warning → bukti. Pakai komponen yang sudah ada (shadcn Button, Card, Badge, Input) agar mudah diimplementasikan A.
3. **CRUD matrix (D6):** baris = layar (30-an rute di `src/app`), kolom = tabel di [05-ERD.md](05-ERD.md), isi C/R/U/D. Layar tanpa tabel atau tabel tanpa layar berarti ada yang kurang. Laporkan ke B.
4. **Kamus data form (D7):** contoh baris: `Checkout › Kode pos | orders.kode_pos | VARCHAR(10) | wajib, 5 digit | "Kode pos harus 5 angka"`.
5. **Uji kegunaan (D8–D9):** skrip 5 tugas (lihat §5.4), SUS 10 pertanyaan standar (Google Form), 5 responden, rekap skor SUS (rumus: ((Σ ganjil − 5) + (25 − Σ genap)) × 2,5).

---

## 9. Checklist demo 20 Desember
1. Login customer → pesan topi di customizer 3D → checkout "Mau Nawar".
2. Login admin → isi harga final → customer unggah bukti → admin verifikasi → stok berkurang (tunjukkan `stock_logs`).
3. Owner → laporan rekap penjualan (view `v_sales_recap`).
4. Admin → Radar Tren → kategori **kaos**, Rp70.000–100.000, oversize → tunjukkan kartu Jalur 1 dan Jalur 2 dengan kekurangan kapasitas. Ulangi untuk **tumbler** agar terlihat atribut dan aspek yang berbeda.
5. Buka bukti (produk pendukung + contoh ulasan) dan jelaskan satu warning beserta Wilson dan label keyakinan.
6. Chat: "Kalau bahannya diganti cotton combed 30s bagaimana?"
7. Ubah kapasitas (mis. aktifkan Heavyweight Cotton 20s) → minta ulang → kartu pindah dari Jalur 2 ke Jalur 1.
8. Matikan `GEMINI_API_KEY` → minta ulang → hasil tetap tampil dengan narasi template.
9. Halaman Validasi → akurasi dan kappa, keseluruhan dan per kategori. Halaman Ringkasan → status 9 kategori.
10. Tunjukkan Swagger dan ERD.

## 10. Masalah umum
| Gejala | Penyebab | Solusi |
|---|---|---|
| `429 RESOURCE_EXHAUSTED` dari Gemini | Kuota free tier habis | Tunggu reset harian (tengah malam waktu Pasifik ≈ 15.00 WIB), perkecil batch, pakai Flash-Lite |
| `npm run build` web error di file server | `tsconfig` root ikut memeriksa `server/` | Tambah `exclude` (lihat §1.2) |
| Cookie login tidak terkirim | CORS | `cors({ origin: CORS_ORIGIN, credentials: true })` + `credentials: 'include'` di FE |
| `products_stok_check` violation | Stok kurang saat diproses | Tampilkan pesan "stok tidak cukup" (409) di admin |
| Prisma tidak mengenali enum/array | Hasil `db pull` | Pakai tipe hasil generate; untuk view, query dengan `prisma.$queryRaw` |
| Model GLB tidak muncul | Path atau ukuran | Cek `products.model_url`, buka di [gltf-viewer.donmccurdy.com](https://gltf-viewer.donmccurdy.com) |
