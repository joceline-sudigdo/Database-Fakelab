# ERD dan Kamus Data — Database Website FAKELAB

- **ERD utama** (bagian 1–6) adalah database **website**: storefront dan panel admin/owner (18 tabel).
- **Lampiran A dan B** berisi ERD dan kamus data modul AI "Radar Tren Produk" (19 tabel). Modul ini adalah fitur di panel admin dan memakai database yang sama.
- DDL lengkap: [schema.sql](schema.sql) (PostgreSQL 16, sudah diuji). Gambar siap tempel: [ERD-website.png](ERD-website.png) dan [ERD-lampiran-AI.png](ERD-lampiran-AI.png). Versi interaktif: [ERD.html](ERD.html). Untuk dbdiagram.io: [erd.dbml](erd.dbml).

## 1. ERD Website

```mermaid
erDiagram
    users |o--o{ expenses : "mencatat"
    product_categories ||--o{ fabric_categories : "punya bahan"
    fabrics ||--o{ fabric_categories : "berlaku"
    order_items ||--|{ order_item_sizes : "per ukuran"
    fabrics ||--o{ order_items : "bahan"
    orders ||--|{ order_items : "berisi"
    print_sizes ||--o{ order_items : "ukuran cetak"
    products ||--o{ order_items : "dipesan"
    print_techniques ||--o{ order_items : "teknik"
    users |o--o{ order_status_history : "mengubah"
    orders ||--o{ order_status_history : "riwayat"
    users ||--o{ orders : "membuat"
    orders ||--o{ payment_proofs : "bukti bayar"
    users |o--o{ payment_proofs : "memverifikasi"
    product_categories ||--o{ portfolio_items : "kategori"
    fabrics |o--o{ portfolio_items : "bahan"
    print_techniques |o--o{ portfolio_items : "teknik"
    product_categories ||--o{ products : "mengelompokkan"
    orders |o--o{ stock_logs : "memicu"
    products ||--o{ stock_logs : "mutasi stok"
    users |o--o{ stock_logs : "mencatat"
    product_categories ||--o{ technique_categories : "punya teknik"
    print_techniques ||--o{ technique_categories : "berlaku"

    users {
        int id PK
        varchar nama
        varchar email UK
        varchar telepon
        varchar password_hash
        enum role
        bool aktif
        timestamptz created_at
    }
    product_categories {
        int id PK
        varchar kode UK
        varchar nama
    }
    products {
        int id PK
        int category_id FK
        varchar nama
        text deskripsi
        int harga_dasar
        int minimal_order
        int estimasi_produksi_hari
        varchar gambar_url
        varchar model_url
        int stok
        int stok_minimum
        bool aktif
        timestamptz created_at
    }
    fabrics {
        int id PK
        varchar nama UK
        int tambahan
        text deskripsi
        bool aktif
    }
    fabric_categories {
        int fabric_id PK, FK
        int category_id PK, FK
    }
    print_techniques {
        int id PK
        varchar nama UK
        int tambahan
        text deskripsi
        bool aktif
    }
    technique_categories {
        int technique_id PK, FK
        int category_id PK, FK
    }
    print_sizes {
        varchar kode PK
        varchar label
        varchar dimensi
        int tambahan
    }
    discount_tiers {
        int id PK
        int min_qty UK
        numeric persen
        varchar catatan
    }
    store_settings {
        varchar key PK
        varchar value
        timestamptz updated_at
    }
    orders {
        int id PK
        varchar kode UK
        int user_id FK
        enum mode
        enum status
        text catatan
        int estimasi_total
        int harga_final
        text catatan_nego
        varchar penerima_nama
        varchar penerima_telepon
        text alamat
        varchar kota
        varchar kode_pos
        timestamptz created_at
        timestamptz updated_at
    }
    order_items {
        int id PK
        int order_id FK
        int product_id FK
        int fabric_id FK
        int technique_id FK
        varchar print_size_kode FK
        enum print_area
        enum side
        char warna_kain
        varchar artwork_url
        jsonb artwork_transform
        int unit_price
        int quantity
        numeric discount_percent
        int film_fee
        int subtotal
        jsonb price_snapshot
    }
    order_item_sizes {
        int order_item_id PK, FK
        enum size PK
        int qty
    }
    order_status_history {
        int id PK
        int order_id FK
        enum status
        text catatan
        int changed_by FK
        timestamptz waktu
    }
    payment_proofs {
        int id PK
        int order_id FK
        varchar file_url
        varchar file_name
        varchar mime
        enum status
        text alasan
        timestamptz uploaded_at
        int verified_by FK
        timestamptz verified_at
    }
    stock_logs {
        int id PK
        int product_id FK
        int delta
        varchar catatan
        int order_id FK
        int user_id FK
        timestamptz waktu
    }
    expenses {
        int id PK
        date tanggal
        varchar deskripsi
        int jumlah
        int created_by FK
        timestamptz created_at
    }
    portfolio_items {
        int id PK
        varchar judul
        int category_id FK
        int technique_id FK
        int fabric_id FK
        int jumlah
        char warna
        varchar gambar_url
        timestamptz created_at
    }
```

## 2. Kardinalitas
| Relasi | Kardinalitas | Penjelasan |
|---|---|---|
| users – orders | 1 : N | Satu customer bisa punya banyak pesanan; satu pesanan milik tepat satu customer. |
| orders – order_items | 1 : N (wajib ≥ 1) | Pesanan minimal berisi satu item. |
| order_items – order_item_sizes | 1 : N (wajib ≥ 1) | Jumlah per ukuran dipisah agar mudah dijumlah dan divalidasi (1NF). |
| orders – order_status_history | 1 : N | Setiap perubahan status tercatat (diisi trigger). |
| orders – payment_proofs | 1 : N | Bukti bisa diunggah ulang setelah ditolak; riwayatnya tetap ada. |
| product_categories – products | 1 : N | Setiap produk masuk satu kategori. |
| fabrics – product_categories | M : N | Lewat `fabric_categories`. Satu bahan berlaku untuk banyak kategori. |
| print_techniques – product_categories | M : N | Lewat `technique_categories`. |
| products / fabrics / print_techniques / print_sizes – order_items | 1 : N | Item menyimpan pilihan customizer + snapshot harga. |
| products – stock_logs | 1 : N | Mutasi stok manual atau dari pesanan. |
| users – order_status_history, payment_proofs, stock_logs, expenses | 1 : N (opsional) | Mencatat admin/owner yang melakukan aksi. |

## 3. Kamus Data Website

### users

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| nama | varchar(100) | Tidak |  | Nama |
| email | varchar(150) | Tidak | UK |  |
| telepon | varchar(20) | Ya |  |  |
| password_hash | varchar(255) | Tidak |  |  |
| role | user_role | Tidak |  | Nilai: customer, admin, owner; Default 'customer' |
| aktif | bool | Tidak |  | Data aktif/tidak (soft delete); Default true |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

### product_categories

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| kode | varchar(20) | Tidak | UK | tshirt, polo, kemeja, hoodie, outerwear, pants, headwear, totebag, tumbler |
| nama | varchar(50) | Tidak |  | Nama |

### products

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| category_id | int | Tidak | FK | FK → product_categories.id |
| nama | varchar(120) | Tidak |  | Nama |
| deskripsi | text | Ya |  | Deskripsi |
| harga_dasar | int | Tidak |  | CHECK harga_dasar >= 0 |
| minimal_order | int | Tidak |  | CHECK minimal_order > 0; Default 12 |
| estimasi_produksi_hari | int | Tidak |  | CHECK estimasi_produksi_hari > 0; Default 14 |
| gambar_url | varchar(255) | Ya |  |  |
| model_url | varchar(255) | Ya |  |  |
| stok | int | Tidak |  | CHECK stok >= 0; Default 0 |
| stok_minimum | int | Tidak |  | CHECK stok_minimum >= 0; Default 0 |
| aktif | bool | Tidak |  | Data aktif/tidak (soft delete); Default true |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

### fabrics

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| nama | varchar(80) | Tidak | UK | Nama |
| tambahan | int | Tidak |  | boleh negatif (lebih murah dari bahan standar); Default 0 |
| deskripsi | text | Ya |  | Deskripsi |
| aktif | bool | Tidak |  | Data aktif/tidak (soft delete); Default true |

### fabric_categories

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| fabric_id | int | Tidak | PK, FK | FK → fabrics.id |
| category_id | int | Tidak | PK, FK | FK → product_categories.id |

### print_techniques

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| nama | varchar(80) | Tidak | UK | Nama |
| tambahan | int | Tidak |  | Tambahan harga per unit (Rp); Default 0 |
| deskripsi | text | Ya |  | Deskripsi |
| aktif | bool | Tidak |  | Data aktif/tidak (soft delete); Default true |

### technique_categories

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| technique_id | int | Tidak | PK, FK | FK → print_techniques.id |
| category_id | int | Tidak | PK, FK | FK → product_categories.id |

### print_sizes

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| kode | varchar(10) | Tidak | PK | A3, A4, A5, LOGO |
| label | varchar(20) | Tidak |  |  |
| dimensi | varchar(30) | Tidak |  | '21 × 30 cm' |
| tambahan | int | Tidak |  | Tambahan harga per unit (Rp); CHECK tambahan >= 0; Default 0 |

### discount_tiers

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| min_qty | int | Tidak | UK | CHECK min_qty > 0 |
| persen | numeric(5,2) | Ya |  | NULL = Vendor Pabrik (nego); CHECK persen IS NULL OR (persen >= 0 AND persen <= 100) |
| catatan | varchar(255) | Ya |  | Catatan |

### store_settings

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| key | varchar(50) | Tidak | PK |  |
| value | varchar(255) | Tidak |  |  |
| updated_at | timestamptz | Tidak |  | Waktu terakhir diubah; Default now() |

### orders

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| kode | varchar(20) | Tidak | UK | FKL-YYMMDD-XXXX |
| user_id | int | Tidak | FK | FK → users.id |
| mode | order_mode | Tidak |  | Nilai: langsung_bayar, mau_nawar |
| status | order_status | Tidak |  | Nilai: pending, perlu_klarifikasi, menunggu_pembayaran, menunggu_verifikasi, diproses, dikirim, selesai, dibatalkan; Default 'pending' |
| catatan | text | Ya |  | Catatan |
| estimasi_total | int | Tidak |  | CHECK estimasi_total >= 0 |
| harga_final | int | Ya |  | CHECK harga_final IS NULL OR harga_final >= 0 |
| catatan_nego | text | Ya |  |  |
| penerima_nama | varchar(100) | Tidak |  |  |
| penerima_telepon | varchar(20) | Tidak |  |  |
| alamat | text | Tidak |  |  |
| kota | varchar(60) | Tidak |  |  |
| kode_pos | varchar(10) | Tidak |  |  |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |
| updated_at | timestamptz | Tidak |  | Waktu terakhir diubah; Default now() |

### order_items

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| order_id | int | Tidak | FK | FK → orders.id |
| product_id | int | Tidak | FK | FK → products.id |
| fabric_id | int | Tidak | FK | FK → fabrics.id |
| technique_id | int | Tidak | FK | FK → print_techniques.id |
| print_size_kode | varchar(10) | Tidak | FK | FK → print_sizes.kode |
| print_area | print_area | Tidak |  | Nilai: front_chest, left_chest, back_a3, left_sleeve, cap_front, cap_side, cap_back, bag_front, bag_back, wrap, one_side |
| side | view_side | Tidak |  | Nilai: front, back; Default 'front' |
| warna_kain | char(7) | Tidak |  | #RRGGBB |
| artwork_url | varchar(255) | Ya |  |  |
| artwork_transform | jsonb | Tidak |  | Default '{"x": 0, "y": 0, "scale": 1}' |
| unit_price | int | Tidak |  | CHECK unit_price >= 0 |
| quantity | int | Tidak |  | CHECK quantity > 0 |
| discount_percent | numeric(5,2) | Tidak |  | Default 0 |
| film_fee | int | Tidak |  | Default 0 |
| subtotal | int | Tidak |  | CHECK subtotal >= 0 |
| price_snapshot | jsonb | Tidak |  | semua komponen harga saat checkout (audit) |

### order_item_sizes

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| order_item_id | int | Tidak | PK, FK | FK → order_items.id |
| size | size_key | Tidak | PK | Nilai: S, M, L, XL, 2XL, 3XL, ALL |
| qty | int | Tidak |  | CHECK qty > 0 |

### order_status_history

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| order_id | int | Tidak | FK | FK → orders.id |
| status | order_status | Tidak |  | Nilai: pending, perlu_klarifikasi, menunggu_pembayaran, menunggu_verifikasi, diproses, dikirim, selesai, dibatalkan |
| catatan | text | Ya |  | Catatan |
| changed_by | int | Ya | FK | NULL = sistem; FK → users.id |
| waktu | timestamptz | Tidak |  | Default now() |

### payment_proofs

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| order_id | int | Tidak | FK | FK → orders.id |
| file_url | varchar(255) | Tidak |  |  |
| file_name | varchar(150) | Tidak |  |  |
| mime | varchar(50) | Tidak |  |  |
| status | proof_status | Tidak |  | Nilai: menunggu, diterima, ditolak; Default 'menunggu' |
| alasan | text | Ya |  | wajib diisi jika ditolak (dicek di API) |
| uploaded_at | timestamptz | Tidak |  | Default now() |
| verified_by | int | Ya | FK | FK → users.id |
| verified_at | timestamptz | Ya |  |  |

### stock_logs

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| product_id | int | Tidak | FK | FK → products.id |
| delta | int | Tidak |  | CHECK delta <> 0 |
| catatan | varchar(255) | Ya |  | Catatan |
| order_id | int | Ya | FK | FK → orders.id |
| user_id | int | Ya | FK | FK → users.id |
| waktu | timestamptz | Tidak |  | Default now() |

### expenses

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| tanggal | date | Tidak |  |  |
| deskripsi | varchar(255) | Tidak |  | Deskripsi |
| jumlah | int | Tidak |  | CHECK jumlah > 0 |
| created_by | int | Ya | FK | FK → users.id |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

### portfolio_items

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| judul | varchar(120) | Tidak |  |  |
| category_id | int | Tidak | FK | FK → product_categories.id |
| technique_id | int | Ya | FK | FK → print_techniques.id |
| fabric_id | int | Ya | FK | FK → fabrics.id |
| jumlah | int | Tidak |  | CHECK jumlah > 0 |
| warna | char(7) | Ya |  |  |
| gambar_url | varchar(255) | Ya |  |  |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

## 4. Normalisasi
- **1NF.** Di kode mock, `Order.items[].config.sizes` adalah objek `{S: 4, M: 6, ...}` (multi-nilai). Di DB dipecah ke `order_item_sizes`. Riwayat status (`Order.riwayat[]`) dipecah ke `order_status_history`. Bukti bayar dipecah ke `payment_proofs`, sehingga riwayat unggah ulang setelah ditolak juga tersimpan.
- **2NF.** Tabel dengan PK komposit (`fabric_categories`, `technique_categories`, `order_item_sizes`) hanya berisi atribut yang bergantung pada seluruh kunci.
- **3NF.** Nama kategori disimpan sekali di `product_categories`, bukan diulang di tiap produk. Pengaturan toko dipisah ke `store_settings` (key-value), bukan kolom di tabel lain.
- **Denormalisasi yang disengaja (dan alasannya):**
  - `orders.penerima_*`, `alamat`, `kota`, `kode_pos` adalah **snapshot** alamat saat checkout. Pesanan lama tidak boleh berubah jika profil berubah.
  - `order_items.unit_price`, `subtotal`, `price_snapshot` adalah **snapshot harga** (wajib menurut proposal: perubahan katalog tidak mengubah quotation lama).
  - `artwork_transform` dan `price_snapshot` berbentuk JSONB karena selalu dibaca utuh dan tidak di-query per kolom.

## 5. Objek database website
| Objek | Jenis | Fungsi |
|---|---|---|
| `v_sales_recap` | View | Rekap omzet per bulan per kategori (pesanan selesai) untuk laporan owner. |
| `orders_status_insert`, `orders_status_update` | Trigger | Riwayat status otomatis. Backend mengisi `SET LOCAL app.user_id` dan `app.status_note` dalam transaksi. |
| `orders_stock` | Trigger | Stok berkurang saat status `diproses` dan kembali jika dibatalkan. `CHECK (stok >= 0)` menolak stok minus. |
| CHECK constraint | Constraint | Harga ≥ 0, qty > 0, persen 0–100, dan lainnya (lihat kamus data). |
| Index | Index | `orders(status)`, `orders(user_id)`, `order_items(order_id)`, `order_status_history(order_id)`, `payment_proofs(order_id)`. |

## 6. Contoh query website
```sql
-- 1) 5 produk terlaris (unit) dari pesanan selesai
SELECT p.nama, pc.nama AS kategori, SUM(oi.quantity) AS unit
FROM order_items oi
JOIN orders o              ON o.id = oi.order_id AND o.status = 'selesai'
JOIN products p            ON p.id = oi.product_id
JOIN product_categories pc ON pc.id = p.category_id
GROUP BY p.nama, pc.nama
ORDER BY unit DESC
LIMIT 5;

-- 2) Omzet, pengeluaran, dan laba kotor per bulan
WITH omzet AS (
  SELECT date_trunc('month', created_at)::date AS bulan, SUM(COALESCE(harga_final, estimasi_total)) AS omzet
  FROM orders WHERE status = 'selesai' GROUP BY 1
), biaya AS (
  SELECT date_trunc('month', tanggal)::date AS bulan, SUM(jumlah) AS pengeluaran FROM expenses GROUP BY 1
)
SELECT COALESCE(o.bulan, b.bulan) AS bulan, COALESCE(omzet, 0) AS omzet, COALESCE(pengeluaran, 0) AS pengeluaran,
       COALESCE(omzet, 0) - COALESCE(pengeluaran, 0) AS laba_kotor
FROM omzet o FULL JOIN biaya b ON b.bulan = o.bulan
ORDER BY bulan;

-- 3) Pesanan yang menunggu verifikasi lebih dari 24 jam
SELECT o.kode, u.nama, pp.uploaded_at
FROM orders o JOIN users u ON u.id = o.user_id
JOIN payment_proofs pp ON pp.order_id = o.id AND pp.status = 'menunggu'
WHERE o.status = 'menunggu_verifikasi' AND pp.uploaded_at < now() - interval '24 hours';

-- 4) Produk dengan stok di bawah minimum
SELECT nama, stok, stok_minimum FROM products WHERE aktif AND stok < stok_minimum ORDER BY stok;

-- 5) Bahan yang boleh dipilih untuk kategori kaos (relasi M:N)
SELECT f.nama, f.tambahan
FROM fabrics f
JOIN fabric_categories fc  ON fc.fabric_id = f.id
JOIN product_categories pc ON pc.id = fc.category_id
WHERE pc.kode = 'tshirt' AND f.aktif;
```

---

# Lampiran A. ERD Modul AI "Radar Tren Produk"

Modul ini berlaku untuk **9 kategori** mitra. Atribut desain dan aspek ulasan setiap kategori disimpan sebagai data di `attribute_defs` dan `aspect_defs`, jadi kategori baru cukup ditambah barisnya. Kotak `users`, `product_categories`, `fabrics`, dan `print_techniques` di diagram adalah tabel website (lihat ERD utama).

```mermaid
erDiagram
    product_categories ||--o{ aspect_defs : "punya aspek"
    product_categories ||--o{ attribute_defs : "punya atribut"
    recommendation_requests ||--o{ chat_messages : "chat"
    users ||--o{ human_labels : "melabeli"
    aspect_defs ||--o{ human_labels : "aspek"
    market_reviews ||--o{ human_labels : "label manusia"
    attribute_defs ||--o{ market_product_attributes : "definisi"
    market_products ||--o{ market_product_attributes : "atribut AI"
    product_categories ||--o{ market_products : "kategori"
    market_sources ||--o{ market_products : "asal"
    market_products ||--o{ market_reviews : "ulasan"
    market_products ||--o{ market_snapshots : "riwayat"
    pipeline_runs |o--o{ market_snapshots : "run_id"
    product_categories |o--o{ pipeline_runs : "category_id"
    users |o--o{ pipeline_runs : "triggered_by"
    product_categories |o--o{ production_capabilities : "category_id"
    fabrics |o--o{ production_capabilities : "fabric_id"
    print_techniques |o--o{ production_capabilities : "technique_id"
    market_products ||--o{ recommendation_evidence : "bukti"
    recommendations ||--|{ recommendation_evidence : "didukung"
    pipeline_runs |o--o{ recommendation_requests : "aggregate_run_id"
    product_categories ||--o{ recommendation_requests : "kategori"
    users ||--o{ recommendation_requests : "meminta"
    aspect_defs ||--o{ recommendation_warnings : "aspect_def_id"
    recommendations ||--o{ recommendation_warnings : "warning"
    recommendation_requests ||--|{ recommendations : "menghasilkan"
    aspect_defs ||--o{ review_aspects : "aspek"
    market_reviews ||--o{ review_aspects : "label AI"
    aspect_defs |o--o{ spec_aggregates : "aspek_terburuk_id"
    attribute_defs |o--o{ spec_aggregates : "attribute_def_id"
    product_categories ||--o{ spec_aggregates : "category_id"
    pipeline_runs ||--o{ spec_aggregates : "menghasilkan"
    product_categories |o--o{ trend_points : "category_id"

    attribute_defs {
        int id PK
        int category_id FK
        varchar kode
        varchar label
        enum sumber
        enum capability_tipe
        text_arr nilai_contoh
    }
    aspect_defs {
        int id PK
        int category_id FK
        varchar kode
        varchar label
    }
    production_capabilities {
        int id PK
        int category_id FK
        enum tipe
        varchar nama
        bool tersedia
        int fabric_id FK
        int technique_id FK
        varchar catatan
        timestamptz updated_at
    }
    market_sources {
        int id PK
        varchar kode UK
        varchar nama
        varchar jenis
    }
    market_products {
        int id PK
        int source_id FK
        int category_id FK
        varchar external_ref
        varchar url
        varchar judul
        text deskripsi
        varchar sub_jenis
        int harga
        enum kelas_harga
        int terjual_total
        bool terjual_perkiraan
        numeric rating_avg
        int jumlah_ulasan
        date tanggal_tayang
        varchar image_url
        bool is_watchlist
        timestamptz first_seen_at
        timestamptz last_seen_at
    }
    market_snapshots {
        int id PK
        int market_product_id FK
        int run_id FK
        timestamptz captured_at
        int harga
        int terjual_total
        numeric rating_avg
        int jumlah_ulasan
    }
    market_reviews {
        int id PK
        int market_product_id FK
        smallint rating
        text teks
        char text_hash
        date tanggal_ulasan
        bool ada_foto_pembeli
        bool is_meaningful
        bool is_duplicate_suspect
        bool is_sarcasm_suspect
        timestamptz processed_at
    }
    market_product_attributes {
        int market_product_id PK, FK
        int attribute_def_id PK, FK
        varchar nilai
        enum sumber
        numeric confidence
        varchar model_version
        timestamptz extracted_at
        bool verified_by_human
    }
    review_aspects {
        int id PK
        int review_id FK
        int aspect_def_id FK
        enum sentimen
        varchar bukti
        varchar model_version
        timestamptz labeled_at
    }
    human_labels {
        int id PK
        int review_id FK
        int annotator_id FK
        int aspect_def_id FK
        enum sentimen
        timestamptz created_at
    }
    pipeline_runs {
        int id PK
        enum mode
        int category_id FK
        enum status
        int triggered_by FK
        timestamptz started_at
        timestamptz finished_at
        int jumlah_produk
        int jumlah_ulasan
        int api_calls
        varchar model_version
        text error_log
    }
    spec_aggregates {
        int id PK
        int run_id FK
        int category_id FK
        enum kelas_harga
        int attribute_def_id FK
        varchar nilai
        int jumlah_produk
        numeric rata2_jual_bulanan
        numeric skor_permintaan
        int ulasan_bermakna
        int aspek_terburuk_id FK
        numeric rasio_keluhan
        numeric wilson_lower
        enum keyakinan
        bool polarisasi
        enum status_matriks
        jsonb detail_aspek
    }
    recommendation_requests {
        int id PK
        int requested_by FK
        int category_id FK
        int aggregate_run_id FK
        int harga_min
        int harga_max
        varchar target_pasar
        varchar_arr sub_jenis
        enum kelas_harga
        jsonb capability_snapshot
        bool llm_used
        timestamptz created_at
    }
    recommendations {
        int id PK
        int request_id FK
        enum jalur
        smallint peringkat
        enum status_matriks
        enum keyakinan
        jsonb spesifikasi
        numeric skor_permintaan
        numeric rasio_keluhan
        numeric wilson_lower
        text narasi
        text_arr poin_disukai
        text_arr kekurangan_kapasitas
        int estimasi_hpp
        text prompt_visual
        smallint feedback_skor
        text feedback_komentar
    }
    recommendation_warnings {
        int id PK
        int recommendation_id FK
        int aspect_def_id FK
        enum level
        numeric persen_keluhan
        int jumlah_ulasan
        bool risiko_qc
        text pesan
        text saran
    }
    recommendation_evidence {
        int recommendation_id PK, FK
        int market_product_id PK, FK
        smallint atribut_cocok
    }
    chat_messages {
        int id PK
        int request_id FK
        enum role
        text konten
        timestamptz created_at
    }
    trend_points {
        varchar keyword PK
        varchar geo PK
        date tanggal PK
        int category_id FK
        smallint nilai
    }
    ai_settings {
        varchar key PK
        varchar value
        varchar keterangan
    }
    fabrics {
        string catatan "tabel website"
    }
    print_techniques {
        string catatan "tabel website"
    }
    product_categories {
        string catatan "tabel website"
    }
    users {
        string catatan "tabel website"
    }
```

### A.1 Kardinalitas penting
| Relasi | Kardinalitas | Penjelasan |
|---|---|---|
| product_categories – attribute_defs / aspect_defs | 1 : N | Definisi atribut dan aspek per kategori. |
| market_products – market_product_attributes | 1 : N | Satu baris per atribut yang berhasil diekstrak. |
| market_reviews – review_aspects | 1 : N | Satu ulasan bisa membahas banyak aspek. |
| recommendation_requests – recommendations | 1 : N (wajib ≥ 1) | Maksimal 3 kartu per jalur. |
| recommendations – market_products | M : N | Lewat `recommendation_evidence`; aplikasi mewajibkan ≥ 3 produk per rekomendasi. |

### A.2 Catatan desain
- **Atribut sebagai baris (bukan kolom).** `market_product_attributes` memakai pola *entity–attribute–value* yang dibatasi `attribute_defs`. Alasannya: kaos punya `gramasi`, topi punya `jumlah_panel`, tumbler punya `kapasitas_ml`; kolom tetap akan membuat banyak NULL dan skema harus diubah setiap ada kategori baru.
- **Kapasitas efektif** dihitung view `v_capabilities`: bahan dan teknik aktif di katalog website + `production_capabilities` (aksesori, mesin, pengecualian).
- **Snapshot dan cache yang disengaja:** `recommendation_requests.capability_snapshot` (audit) dan `spec_aggregates` (hasil hitung per batch agar rekomendasi ≤ 10 detik).

### A.3 Objek database modul AI
| Objek | Jenis | Fungsi |
|---|---|---|
| `wilson_lower(neg, n, z)` | Function SQL | Batas bawah Wilson (persen) untuk rasio keluhan. Contoh: `wilson_lower(9, 60)` = 8,10. |
| `v_product_monthly_sales` | View (CTE + window function) | Estimasi penjualan bulanan per produk pasar. |
| `v_aspect_complaints` | View (agregasi FILTER) | Jumlah negatif/positif/n dan Wilson per produk per aspek. |
| `v_capabilities` | View (UNION ALL) | Kapasitas efektif mitra per kategori. |

### A.4 Contoh query modul AI
```sql
-- 1) Keluhan terburuk per bahan untuk kategori kaos, kelas menengah
SELECT mpa.nilai AS bahan, vc.aspek, SUM(vc.neg) AS neg, SUM(vc.n) AS n,
       wilson_lower(SUM(vc.neg)::int, SUM(vc.n)::int) AS wilson_persen
FROM v_aspect_complaints vc
JOIN market_products mp            ON mp.id = vc.market_product_id
JOIN product_categories pc         ON pc.id = mp.category_id AND pc.kode = 'tshirt'
JOIN attribute_defs ad             ON ad.category_id = pc.id AND ad.kode = 'bahan'
JOIN market_product_attributes mpa ON mpa.market_product_id = mp.id AND mpa.attribute_def_id = ad.id
WHERE mp.kelas_harga = 'menengah'
GROUP BY mpa.nilai, vc.aspek
HAVING SUM(vc.n) >= 15
ORDER BY wilson_persen DESC;

-- 2) Skor permintaan relatif per model, dibanding rata-rata semua produk di kategori + kelas harga yang sama
WITH kelas AS (
  SELECT category_id, kelas_harga, AVG(jual_bulanan) AS rata2
  FROM v_product_monthly_sales GROUP BY category_id, kelas_harga
)
SELECT pc.kode AS kategori, ms.kelas_harga, mpa.nilai AS model, COUNT(*) AS produk,
       round(AVG(ms.jual_bulanan) / NULLIF(k.rata2, 0), 3) AS skor_permintaan
FROM v_product_monthly_sales ms
JOIN product_categories pc         ON pc.id = ms.category_id
JOIN attribute_defs ad             ON ad.category_id = ms.category_id AND ad.kode = 'model_potongan'
JOIN market_product_attributes mpa ON mpa.market_product_id = ms.market_product_id AND mpa.attribute_def_id = ad.id
JOIN kelas k                       ON k.category_id = ms.category_id AND k.kelas_harga = ms.kelas_harga
GROUP BY pc.kode, ms.kelas_harga, mpa.nilai, k.rata2
ORDER BY pc.kode, ms.kelas_harga, skor_permintaan DESC;

-- 3) Akurasi label AI vs manusia per kategori
SELECT pc.kode AS kategori, round(100.0 * AVG((ra.sentimen = hl.sentimen)::int), 1) AS akurasi_persen, COUNT(*) AS sampel
FROM human_labels hl
JOIN review_aspects ra     ON ra.review_id = hl.review_id AND ra.aspect_def_id = hl.aspect_def_id
JOIN aspect_defs ad        ON ad.id = hl.aspect_def_id
JOIN product_categories pc ON pc.id = ad.category_id
GROUP BY pc.kode ORDER BY pc.kode;

-- 4) Kapasitas yang belum dimiliki per kategori (bahan Jalur 2)
SELECT pc.kode, v.tipe, v.nama FROM v_capabilities v
JOIN product_categories pc ON pc.id = v.category_id
WHERE NOT v.tersedia ORDER BY pc.kode, v.tipe;
```

# Lampiran B. Kamus Data Modul AI

### attribute_defs

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| category_id | int | Tidak | FK | FK → product_categories.id |
| kode | varchar(30) | Tidak |  |  |
| label | varchar(60) | Tidak |  |  |
| sumber | attribute_source | Tidak |  | vision = dari foto, teks = dari judul/deskripsi; Nilai: vision, teks, manual |
| capability_tipe | capability_type | Ya |  | diisi jika atribut ini dicek ke kapasitas mitra; Nilai: bahan, teknik_dekorasi, aksesori, mesin |
| nilai_contoh | text[] | Tidak |  | Default '{}' |

UNIQUE gabungan: (kode, category_id).

### aspect_defs

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| category_id | int | Tidak | FK | FK → product_categories.id |
| kode | varchar(30) | Tidak |  |  |
| label | varchar(60) | Tidak |  |  |

UNIQUE gabungan: (kode, category_id).

### production_capabilities

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| category_id | int | Ya | FK | NULL = semua kategori; FK → product_categories.id |
| tipe | capability_type | Tidak |  | Nilai: bahan, teknik_dekorasi, aksesori, mesin |
| nama | varchar(80) | Tidak |  | Nama |
| tersedia | bool | Tidak |  | Default true |
| fabric_id | int | Ya | FK | FK → fabrics.id |
| technique_id | int | Ya | FK | FK → print_techniques.id |
| catatan | varchar(255) | Ya |  | Catatan |
| updated_at | timestamptz | Tidak |  | Waktu terakhir diubah; Default now() |

UNIQUE gabungan: (nama, tipe, category_id).

### market_sources

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| kode | varchar(30) | Tidak | UK | tokopedia, shopee, lazada, mitra, prdect_id, simulasi |
| nama | varchar(80) | Tidak |  | Nama |
| jenis | varchar(30) | Tidak |  | marketplace / internal / dataset_publik / simulasi |

### market_products

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| source_id | int | Tidak | FK | FK → market_sources.id |
| category_id | int | Tidak | FK | FK → product_categories.id |
| external_ref | varchar(50) | Tidak |  | ID buatan tim, bukan ID toko |
| url | varchar(500) | Ya |  |  |
| judul | varchar(255) | Tidak |  |  |
| deskripsi | text | Ya |  | Deskripsi |
| sub_jenis | varchar(40) | Ya |  | mis. kaos: oversize; topi: dad_hat; tumbler: botol_olahraga |
| harga | int | Tidak |  | CHECK harga > 0 |
| kelas_harga | price_class | Ya |  | diisi pipeline (persentil P33/P66 per kategori); Nilai: ekonomis, menengah, premium |
| terjual_total | int | Tidak |  | CHECK terjual_total >= 0; Default 0 |
| terjual_perkiraan | bool | Tidak |  | TRUE jika dari "1rb+ terjual"; Default false |
| rating_avg | numeric(2,1) | Ya |  | CHECK rating_avg BETWEEN 0 AND 5 |
| jumlah_ulasan | int | Tidak |  | Default 0 |
| tanggal_tayang | date | Ya |  |  |
| image_url | varchar(500) | Ya |  |  |
| is_watchlist | bool | Tidak |  | Default false |
| first_seen_at | timestamptz | Tidak |  | Default now() |
| last_seen_at | timestamptz | Tidak |  | Default now() |

UNIQUE gabungan: (external_ref, source_id).

### market_snapshots

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| market_product_id | int | Tidak | FK | FK → market_products.id |
| run_id | int | Ya | FK | FK → pipeline_runs.id |
| captured_at | timestamptz | Tidak |  | Default now() |
| harga | int | Tidak |  |  |
| terjual_total | int | Tidak |  |  |
| rating_avg | numeric(2,1) | Ya |  |  |
| jumlah_ulasan | int | Ya |  |  |

UNIQUE gabungan: (captured_at, market_product_id).

### market_reviews

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| market_product_id | int | Tidak | FK | FK → market_products.id |
| rating | smallint | Tidak |  | CHECK rating BETWEEN 1 AND 5 |
| teks | text | Tidak |  |  |
| text_hash | char(64) | Tidak |  | sha256 teks ter-normalisasi |
| tanggal_ulasan | date | Ya |  |  |
| ada_foto_pembeli | bool | Tidak |  | Default false |
| is_meaningful | bool | Ya |  | NULL = belum diproses |
| is_duplicate_suspect | bool | Tidak |  | Default false |
| is_sarcasm_suspect | bool | Tidak |  | Default false |
| processed_at | timestamptz | Ya |  |  |

UNIQUE gabungan: (text_hash, market_product_id).

### market_product_attributes

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| market_product_id | int | Tidak | PK, FK | FK → market_products.id |
| attribute_def_id | int | Tidak | PK, FK | FK → attribute_defs.id |
| nilai | varchar(80) | Tidak |  |  |
| sumber | attribute_source | Tidak |  | Nilai: vision, teks, manual |
| confidence | numeric(3,2) | Ya |  | CHECK confidence BETWEEN 0 AND 1 |
| model_version | varchar(60) | Tidak |  | Versi model AI yang menghasilkan data |
| extracted_at | timestamptz | Tidak |  | Default now() |
| verified_by_human | bool | Tidak |  | Default false |

### review_aspects

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| review_id | int | Tidak | FK | FK → market_reviews.id |
| aspect_def_id | int | Tidak | FK | FK → aspect_defs.id |
| sentimen | sentiment_label | Tidak |  | Nilai: positif, negatif, netral, ambigu |
| bukti | varchar(255) | Ya |  |  |
| model_version | varchar(60) | Tidak |  | Versi model AI yang menghasilkan data |
| labeled_at | timestamptz | Tidak |  | Default now() |

UNIQUE gabungan: (model_version, aspect_def_id, review_id).

### human_labels

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| review_id | int | Tidak | FK | FK → market_reviews.id |
| annotator_id | int | Tidak | FK | FK → users.id |
| aspect_def_id | int | Tidak | FK | FK → aspect_defs.id |
| sentimen | sentiment_label | Tidak |  | Nilai: positif, negatif, netral, ambigu |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

UNIQUE gabungan: (aspect_def_id, annotator_id, review_id).

### pipeline_runs

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| mode | pipeline_mode | Tidak |  | Nilai: full, watchlist, import, trends |
| category_id | int | Ya | FK | NULL = semua kategori; FK → product_categories.id |
| status | run_status | Tidak |  | Nilai: berjalan, sukses, gagal, sebagian; Default 'berjalan' |
| triggered_by | int | Ya | FK | NULL = terjadwal/CLI; FK → users.id |
| started_at | timestamptz | Tidak |  | Default now() |
| finished_at | timestamptz | Ya |  |  |
| jumlah_produk | int | Tidak |  | Default 0 |
| jumlah_ulasan | int | Tidak |  | Default 0 |
| api_calls | int | Tidak |  | Default 0 |
| model_version | varchar(60) | Ya |  | Versi model AI yang menghasilkan data |
| error_log | text | Ya |  |  |

### spec_aggregates

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| run_id | int | Tidak | FK | FK → pipeline_runs.id |
| category_id | int | Tidak | FK | FK → product_categories.id |
| kelas_harga | price_class | Tidak |  | Nilai: ekonomis, menengah, premium |
| attribute_def_id | int | Ya | FK | NULL = kombinasi; FK → attribute_defs.id |
| nilai | varchar(160) | Tidak |  | 'oversize' atau 'oversize/cotton combed 24s/plastisol' |
| jumlah_produk | int | Tidak |  |  |
| rata2_jual_bulanan | numeric(10,2) | Tidak |  |  |
| skor_permintaan | numeric(6,3) | Tidak |  |  |
| ulasan_bermakna | int | Tidak |  |  |
| aspek_terburuk_id | int | Ya | FK | FK → aspect_defs.id |
| rasio_keluhan | numeric(5,2) | Ya |  |  |
| wilson_lower | numeric(5,2) | Ya |  |  |
| keyakinan | confidence_lvl | Tidak |  | Nilai: data_belum_cukup, sedang, tinggi |
| polarisasi | bool | Tidak |  | Default false |
| status_matriks | matrix_status | Tidak |  | Nilai: rekomendasi_utama, warning_celah_perbaikan, niche_potensial, hindari, pantau |
| detail_aspek | jsonb | Tidak |  | Default '{}' |

UNIQUE gabungan: (nilai, attribute_def_id, kelas_harga, category_id, run_id).

### recommendation_requests

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| requested_by | int | Tidak | FK | FK → users.id |
| category_id | int | Tidak | FK | FK → product_categories.id |
| aggregate_run_id | int | Ya | FK | FK → pipeline_runs.id |
| harga_min | int | Tidak |  | CHECK harga_min > 0 |
| harga_max | int | Tidak |  |  |
| target_pasar | varchar(255) | Tidak |  |  |
| sub_jenis | varchar[] | Tidak |  | Default '{}' |
| kelas_harga | price_class | Ya |  | Nilai: ekonomis, menengah, premium |
| capability_snapshot | jsonb | Tidak |  |  |
| llm_used | bool | Tidak |  | Default true |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

### recommendations

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| request_id | int | Tidak | FK | FK → recommendation_requests.id |
| jalur | rec_path | Tidak |  | Nilai: siap_produksi, peluang_pasar |
| peringkat | smallint | Tidak |  | CHECK peringkat BETWEEN 1 AND 10 |
| status_matriks | matrix_status | Tidak |  | Nilai: rekomendasi_utama, warning_celah_perbaikan, niche_potensial, hindari, pantau |
| keyakinan | confidence_lvl | Tidak |  | Nilai: data_belum_cukup, sedang, tinggi |
| spesifikasi | jsonb | Tidak |  | {kode_atribut: nilai} sesuai attribute_defs kategori |
| skor_permintaan | numeric(6,3) | Tidak |  |  |
| rasio_keluhan | numeric(5,2) | Ya |  |  |
| wilson_lower | numeric(5,2) | Ya |  |  |
| narasi | text | Tidak |  |  |
| poin_disukai | text[] | Tidak |  | Default '{}' |
| kekurangan_kapasitas | text[] | Tidak |  | Default '{}' |
| estimasi_hpp | int | Ya |  |  |
| prompt_visual | text | Ya |  |  |
| feedback_skor | smallint | Ya |  | CHECK feedback_skor BETWEEN 1 AND 5 |
| feedback_komentar | text | Ya |  |  |

UNIQUE gabungan: (peringkat, jalur, request_id).

### recommendation_warnings

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| recommendation_id | int | Tidak | FK | FK → recommendations.id |
| aspect_def_id | int | Tidak | FK | FK → aspect_defs.id |
| level | warning_level | Tidak |  | Nilai: tinggi, sedang |
| persen_keluhan | numeric(5,2) | Tidak |  |  |
| jumlah_ulasan | int | Tidak |  |  |
| risiko_qc | bool | Tidak |  | Default false |
| pesan | text | Tidak |  |  |
| saran | text | Tidak |  |  |

### recommendation_evidence

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| recommendation_id | int | Tidak | PK, FK | FK → recommendations.id |
| market_product_id | int | Tidak | PK, FK | FK → market_products.id |
| atribut_cocok | smallint | Tidak |  | CHECK atribut_cocok >= 1 |

### chat_messages

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| id | int | Tidak | PK | ID unik (auto increment) |
| request_id | int | Tidak | FK | FK → recommendation_requests.id |
| role | chat_role | Tidak |  | Nilai: user, assistant |
| konten | text | Tidak |  |  |
| created_at | timestamptz | Tidak |  | Waktu data dibuat; Default now() |

### trend_points

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| keyword | varchar(60) | Tidak | PK |  |
| geo | varchar(10) | Tidak | PK | Default 'ID' |
| tanggal | date | Tidak | PK |  |
| category_id | int | Ya | FK | FK → product_categories.id |
| nilai | smallint | Tidak |  | CHECK nilai BETWEEN 0 AND 100 |

### ai_settings

| Kolom | Tipe | Null | Kunci | Keterangan |
|---|---|---|---|---|
| key | varchar(50) | Tidak | PK |  |
| value | varchar(100) | Tidak |  |  |
| keterangan | varchar(255) | Ya |  |  |
