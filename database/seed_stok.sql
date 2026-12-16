-- =====================================================================
-- FAKELAB — seed_stok.sql (C3: katalog, bahan dasar, resep/BOM, stok awal)
-- Jalankan SETELAH schema.sql dan supabase_setup.sql (Supabase SQL Editor atau psql).
-- Idempoten: aman dijalankan ulang. Baris yang sudah ada tidak diduplikasi,
-- dan stok awal hanya diberikan ke bahan yang belum pernah punya mutasi.
--
-- Isi:
--   A. Katalog dari src/mock/data.ts: produk, kain, teknik, relasi kategori
--   B. Bahan pendukung tambahan (tinta per teknik, benang, kemasan tumbler)
--   C. Resep: product_bom (kemasan) dan technique_bom (tinta × ukuran cetak)
--   D. Bahan dasar: produk × kain × 8 warna palet customizer × ukuran
--   E. Harga beli dan stok awal (penyesuaian "Stok awal", tidak tercatat sebagai pengeluaran)
-- =====================================================================
BEGIN;

-- ---------------------------------------------------------------------
-- A. Katalog
-- ---------------------------------------------------------------------
CREATE TEMP TABLE seed_products (slug TEXT, kategori TEXT, nama TEXT, deskripsi TEXT, harga INT,
                                 min_order INT, hari INT, gambar TEXT, model TEXT) ON COMMIT DROP;
INSERT INTO seed_products VALUES
 ('TSH','tshirt','Kaos Oversize Boxy','Kaos potongan boxy untuk produksi custom.',65000,12,14,'/images/tshirt.jpg','/models/tshirt.glb'),
 ('PLO','polo','Polo Shirt Lacoste','Polo kerah rib, cocok untuk seragam kantor dan komunitas.',85000,12,14,'/images/polo.jpg','/models/polo.glb'),
 ('KMJ','kemeja','Kemeja PDH Lengan Panjang','Kemeja drill untuk seragam organisasi dan PDH.',135000,12,18,'/images/kemeja.jpg','/models/kemeja.glb'),
 ('HOD','hoodie','Hoodie Pullover','Hoodie fleece dengan kantong kanguru.',160000,12,18,'/images/hoodie.jpg','/models/hoodie.glb'),
 ('JKT','outerwear','Jaket Coach','Jaket coach ringan, siap sablon dada dan punggung.',150000,12,21,'/images/jacket.jpg','/models/jacket.glb'),
 ('CLN','pants','Celana Panjang Cargo','Celana cargo dengan opsi sablon paha.',120000,12,18,'/images/pants.jpg','/models/pants.glb'),
 ('TPI','headwear','Topi Baseball 6 Panel','Topi 6 panel dengan area sablon depan.',45000,12,12,'/images/cap.jpg','/models/cap.glb'),
 ('TTB','totebag','Totebag Kanvas','Totebag kanvas tebal untuk merchandise event.',30000,24,10,'/images/totebag.jpg','/models/totebag.glb'),
 ('TMB','tumbler','Tumbler Stainless 500 ml','Tumbler stainless double wall, cetak keliling atau satu sisi.',55000,24,10,'/images/tumbler.jpg','/models/tumbler.glb');

INSERT INTO products(category_id, nama, deskripsi, harga_dasar, minimal_order, estimasi_produksi_hari, gambar_url, model_url)
SELECT c.id, s.nama, s.deskripsi, s.harga, s.min_order, s.hari, s.gambar, s.model
  FROM seed_products s JOIN product_categories c ON c.kode = s.kategori
 WHERE NOT EXISTS (SELECT 1 FROM products p WHERE p.nama = s.nama);

-- slug: kode pendek kain untuk kode bahan dasar. kategori: daftar kode kategori.
CREATE TEMP TABLE seed_fabrics (slug TEXT, nama TEXT, tambahan INT, deskripsi TEXT, kategori TEXT[]) ON COMMIT DROP;
INSERT INTO seed_fabrics VALUES
 ('24S','Cotton Combed 24s',0,'Halus, adem, bahan standar.','{tshirt}'),
 ('30S','Cotton Combed 30s',-3000,'Lebih tipis dan ringan, nyaman untuk cuaca panas.','{tshirt}'),
 ('16S','Heavyweight Cotton 16s',12000,'Tebal, jatuh kaku, cocok untuk boxy fit.','{tshirt}'),
 ('CVC','CVC 24s (Katun-Poliester)',-5000,'Campuran katun & poliester, tidak mudah melar.','{tshirt}'),
 ('LCT','Lacoste Cotton (Pique)',0,'Tekstur pori khas polo, adem dan menyerap keringat.','{polo}'),
 ('LCV','Lacoste CVC',-5000,'Campuran katun-poliester, warna awet dan tidak mudah kusut.','{polo}'),
 ('LPE','Lacoste PE',-12000,'Poliester ekonomis untuk seragam event jumlah besar.','{polo}'),
 ('DRL','Drill American',0,'Kain kokoh untuk kemeja PDH dan celana.','{kemeja,pants}'),
 ('OXF','Oxford',8000,'Anyaman rapi, kesan formal, nyaman dipakai seharian.','{kemeja}'),
 ('TRP','Tropical',-6000,'Ringan dan jatuh, umum untuk seragam kantor.','{kemeja}'),
 ('HFL','Heavy Fleece 330 GSM',35000,'Tebal dan hangat untuk hoodie dan jaket.','{hoodie,outerwear}'),
 ('CFL','Cotton Fleece 280 GSM',20000,'Bagian dalam berbulu halus, hangat tapi tidak terlalu tebal.','{hoodie}'),
 ('BTR','Baby Terry',10000,'Bagian dalam bertekstur handuk, cocok untuk cuaca tropis.','{hoodie}'),
 ('TSL','Taslan Waterproof',10000,'Ringan dan tahan cipratan air untuk jaket.','{outerwear}'),
 ('PRS','Parasut',0,'Ringan, cepat kering, populer untuk jaket coach.','{outerwear}'),
 ('TWL','Cotton Twill',0,'Kain tebal untuk topi dan celana.','{headwear,pants}'),
 ('CHN','Chino Stretch',15000,'Sedikit elastis, nyaman untuk bergerak.','{pants}'),
 ('RFL','Rafel',-5000,'Kain ekonomis untuk topi event.','{headwear}'),
 ('MSH','Twill + Jaring (Trucker)',5000,'Panel depan twill, belakang jaring agar sirkulasi udara lancar.','{headwear}'),
 ('KNV','Kanvas 12 oz',0,'Kanvas tebal, kuat menahan beban.','{totebag}'),
 ('DRB','Drill',-4000,'Lebih tipis dari kanvas, tetap kuat untuk pemakaian harian.','{totebag}'),
 ('BLC','Blacu',-8000,'Kain tipis ekonomis untuk goodie bag.','{totebag}'),
 ('SPB','Spunbond',-15000,'Kain non-woven paling ekonomis untuk seminar.','{totebag}'),
 ('SS3','Stainless Steel 304',0,'Double wall, menjaga suhu minuman.','{tumbler}'),
 ('ALU','Aluminium',-8000,'Ringan, satu lapis, cocok untuk botol olahraga.','{tumbler}'),
 ('TRT','Plastik Tritan (BPA free)',-15000,'Ringan, bening, aman untuk minuman.','{tumbler}');

INSERT INTO fabrics(nama, tambahan, deskripsi)
SELECT nama, tambahan, deskripsi FROM seed_fabrics
ON CONFLICT (nama) DO NOTHING;

INSERT INTO fabric_categories(fabric_id, category_id)
SELECT f.id, c.id
  FROM seed_fabrics s
  JOIN fabrics f ON f.nama = s.nama
  JOIN product_categories c ON c.kode = ANY (s.kategori)
ON CONFLICT DO NOTHING;

CREATE TEMP TABLE seed_techniques (nama TEXT, tambahan INT, deskripsi TEXT, kategori TEXT[]) ON COMMIT DROP;
INSERT INTO seed_techniques VALUES
 ('Plastisol',0,'Tinta tebal, warna pekat, tahan lama.','{tshirt,polo,kemeja,hoodie,outerwear,pants,headwear,totebag}'),
 ('DTF Industrial HD',5000,'Detail tinggi, full color.','{tshirt,polo,kemeja,hoodie,outerwear,pants,headwear,totebag}'),
 ('Discharge',4000,'Tinta meresap, hasil lembut seperti tanpa lapisan.','{tshirt,polo,hoodie}'),
 ('High Density 3D',8000,'Tinta timbul bertekstur 3D.','{tshirt,polo,kemeja,hoodie,outerwear,pants,headwear,totebag}'),
 ('Bordir',12000,'Desain dijahit dengan benang, kesan premium.','{polo,kemeja,hoodie,outerwear,headwear}'),
 ('UV Print',10000,'Cetak full color langsung di permukaan keras.','{tumbler}'),
 ('Laser Engraving',7000,'Grafir permanen di logam, satu warna.','{tumbler}');

INSERT INTO print_techniques(nama, tambahan, deskripsi)
SELECT nama, tambahan, deskripsi FROM seed_techniques
ON CONFLICT (nama) DO NOTHING;

INSERT INTO technique_categories(technique_id, category_id)
SELECT t.id, c.id
  FROM seed_techniques s
  JOIN print_techniques t ON t.nama = s.nama
  JOIN product_categories c ON c.kode = ANY (s.kategori)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- B. Bahan pendukung tambahan (tinta plastisol, film, kemasan standar sudah ada di schema.sql)
-- ---------------------------------------------------------------------
INSERT INTO materials(kode, nama, kelompok, satuan, stok_minimum) VALUES
 ('FILM-DTF','Film DTF (roll 60 cm)','film','meter',10),
 ('BUBUK-DTF','Bubuk lem DTF','tinta','gram',500),
 ('TINTA-DTF-CMYK','Tinta DTF CMYK+W','tinta','ml',500),
 ('TINTA-DISCHARGE','Tinta discharge','tinta','gram',1000),
 ('TINTA-HD','Tinta high density','tinta','gram',1000),
 ('BENANG-BORDIR','Benang bordir','aksesori','meter',2000),
 ('TINTA-UV','Tinta UV','tinta','ml',200),
 ('DUS-TUMBLER','Dus tumbler','kemasan','pcs',50)
ON CONFLICT (kode) DO NOTHING;

-- ---------------------------------------------------------------------
-- C. Resep (BOM)
-- ---------------------------------------------------------------------
-- Kemasan per pcs: pakaian pakai paket kemasan standar; topi/totebag tanpa label ukuran; tumbler pakai dus.
INSERT INTO product_bom(product_id, material_id, qty_per_pcs)
SELECT p.id, m.id, 1
  FROM products p
  JOIN product_categories c ON c.id = p.category_id
  JOIN materials m ON m.kode = CASE
         WHEN c.kode IN ('tshirt','polo','kemeja','hoodie','outerwear','pants') THEN 'PKT-KEMAS-STD'
         WHEN c.kode IN ('headwear','totebag') THEN 'PLASTIK-OPP'
         WHEN c.kode = 'tumbler' THEN 'DUS-TUMBLER' END
ON CONFLICT DO NOTHING;

INSERT INTO product_bom(product_id, material_id, qty_per_pcs)
SELECT p.id, m.id, 1
  FROM products p
  JOIN product_categories c ON c.id = p.category_id AND c.kode IN ('headwear','totebag','tumbler')
  JOIN materials m ON m.kode = 'STIKER-LOGO'
ON CONFLICT DO NOTHING;

-- Tinta per pcs menurut teknik × ukuran cetak (A3, A4, A5, LOGO).
-- Plastisol: putih sebagai alas (underbase) + hitam. Laser engraving tidak memakai bahan habis pakai.
INSERT INTO technique_bom(technique_id, print_size_kode, material_id, qty_per_pcs)
SELECT t.id, r.ukuran, m.id, r.qty
  FROM (VALUES
   ('Plastisol','TINTA-PLS-PTH', 15, 9, 6, 3),
   ('Plastisol','TINTA-PLS-HTM', 10, 6, 4, 2),
   ('DTF Industrial HD','FILM-DTF', 0.42, 0.30, 0.21, 0.10),
   ('DTF Industrial HD','BUBUK-DTF', 12, 7, 4, 2),
   ('DTF Industrial HD','TINTA-DTF-CMYK', 6, 3.5, 2, 1),
   ('Discharge','TINTA-DISCHARGE', 25, 15, 10, 5),
   ('High Density 3D','TINTA-HD', 35, 20, 14, 7),
   ('Bordir','BENANG-BORDIR', 400, 250, 150, 60),
   ('UV Print','TINTA-UV', 3, 2, 1.2, 0.5)
  ) AS b(teknik, kode, a3, a4, a5, logo)
  CROSS JOIN LATERAL (VALUES ('A3', b.a3::numeric), ('A4', b.a4::numeric),
                             ('A5', b.a5::numeric), ('LOGO', b.logo::numeric)) AS r(ukuran, qty)
  JOIN print_techniques t ON t.nama = b.teknik
  JOIN materials m ON m.kode = b.kode
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- D. Bahan dasar: produk × kain yang diizinkan × 8 warna palet × ukuran
-- Warna = swatch di src/components/customizer/FabricColorSelector.tsx (huruf besar, sesuai CHECK).
-- Pakaian: S–3XL. Topi, totebag, tumbler: ALL.
-- Kode: BD-<produk>-<kain>-<warna hex>-<ukuran>, contoh BD-TSH-24S-FFFFFF-M
-- ---------------------------------------------------------------------
CREATE TEMP TABLE seed_colors (hex CHAR(7), nama TEXT, utama BOOLEAN) ON COMMIT DROP;
INSERT INTO seed_colors VALUES
 ('#111316','Hitam',TRUE),('#2B2F36','Abu tua',FALSE),('#FFFFFF','Putih',TRUE),('#E8E2D6','Krem',FALSE),
 ('#8A1C1C','Marun',FALSE),('#1F3A5F','Navy',FALSE),('#2F4A3A','Hijau army',FALSE),('#C9A227','Mustard',FALSE);

INSERT INTO materials(kode, nama, kelompok, satuan, product_id, fabric_id, warna, size, stok_minimum)
SELECT 'BD-' || sp.slug || '-' || sf.slug || '-' || substr(w.hex, 2) || '-' || sz.size,
       left(p.nama || ' · ' || f.nama || ' · ' || w.nama || CASE WHEN sz.size = 'ALL' THEN '' ELSE ' · ' || sz.size END, 120),
       'bahan_dasar', 'pcs', p.id, f.id, w.hex, sz.size::size_key,
       CASE WHEN sz.size = 'ALL' THEN 12 ELSE 6 END
  FROM seed_products sp
  JOIN products p ON p.nama = sp.nama
  JOIN seed_fabrics sf ON sp.kategori = ANY (sf.kategori)
  JOIN fabrics f ON f.nama = sf.nama
  CROSS JOIN seed_colors w
  CROSS JOIN LATERAL unnest(CASE WHEN sp.kategori IN ('headwear','totebag','tumbler')
                                 THEN ARRAY['ALL'] ELSE ARRAY['S','M','L','XL','2XL','3XL'] END) AS sz(size)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------
-- E. Harga beli dan stok awal
-- Harga beli hanya diisi bila masih 0 (tidak menimpa harga dari pembelian nyata).
-- Stok awal lewat fn_adjust_stock: tercatat di stock_movements sebagai 'penyesuaian'
-- "Stok awal", tetapi tidak masuk expenses sehingga laporan kas tetap bersih.
-- Pembelian berikutnya dicatat owner lewat material_purchases (masuk expenses).
-- ---------------------------------------------------------------------
UPDATE materials m SET harga_beli_terakhir = x.harga
  FROM (VALUES ('TINTA-PLS-HTM',180),('TINTA-PLS-PTH',200),('FILM-SCREEN',15000),('PLASTIK-OPP',400),
               ('LABEL-UKURAN',150),('STIKER-LOGO',300),('FILM-DTF',45000),('BUBUK-DTF',250),
               ('TINTA-DTF-CMYK',600),('TINTA-DISCHARGE',220),('TINTA-HD',260),('BENANG-BORDIR',8),
               ('TINTA-UV',1500),('DUS-TUMBLER',2500)) AS x(kode, harga)
 WHERE m.kode = x.kode AND m.harga_beli_terakhir = 0;

-- Harga beli bahan dasar ≈ 55% harga dasar produk + tambahan kain (minimal Rp10.000)
UPDATE materials m SET harga_beli_terakhir = GREATEST(round(p.harga_dasar * 0.55)::int + f.tambahan, 10000)
  FROM products p, fabrics f
 WHERE m.kelompok = 'bahan_dasar' AND p.id = m.product_id AND f.id = m.fabric_id
   AND m.harga_beli_terakhir = 0;

DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT m.id,
               CASE
                 -- Bahan pendukung
                 WHEN m.kode IN ('TINTA-PLS-HTM','TINTA-PLS-PTH','TINTA-DISCHARGE','TINTA-HD') THEN 10000
                 WHEN m.kode IN ('BUBUK-DTF')                       THEN 5000
                 WHEN m.kode IN ('TINTA-DTF-CMYK')                  THEN 2000
                 WHEN m.kode = 'TINTA-UV'                           THEN 1000
                 WHEN m.kode = 'FILM-DTF'                           THEN 100
                 WHEN m.kode = 'FILM-SCREEN'                        THEN 30
                 WHEN m.kode = 'BENANG-BORDIR'                      THEN 50000
                 WHEN m.kode IN ('PLASTIK-OPP','LABEL-UKURAN','STIKER-LOGO') THEN 2000
                 WHEN m.kode = 'DUS-TUMBLER'                        THEN 300
                 -- Bahan dasar (hitam dan putih = warna utama, stok lebih banyak).
                 -- Celana Chino warna non-utama sengaja di bawah stok minimum
                 -- supaya status 'menipis' di v_material_stock bisa didemokan.
                 WHEN m.kelompok = 'bahan_dasar' AND m.size = 'ALL' THEN CASE WHEN w.utama THEN 48 ELSE 24 END
                 WHEN m.kelompok = 'bahan_dasar' AND m.kode LIKE 'BD-CLN-CHN-%' AND NOT w.utama THEN 3
                 WHEN m.kelompok = 'bahan_dasar' AND m.size IN ('2XL','3XL') THEN CASE WHEN w.utama THEN 12 ELSE 6 END
                 WHEN m.kelompok = 'bahan_dasar' THEN CASE WHEN w.utama THEN 24 ELSE 12 END
               END AS qty
          FROM materials m
          LEFT JOIN products p ON p.id = m.product_id
          LEFT JOIN product_categories c ON c.id = p.category_id
          LEFT JOIN seed_colors w ON w.hex = m.warna
         WHERE m.kelompok <> 'paket'
           AND m.on_hand = 0
           AND NOT EXISTS (SELECT 1 FROM stock_movements sm WHERE sm.material_id = m.id)
         ORDER BY m.id
    LOOP
        IF r.qty IS NOT NULL AND r.qty > 0 THEN
            PERFORM fn_adjust_stock(r.id, r.qty, 'Stok awal');
        END IF;
    END LOOP;
END $$;

COMMIT;

-- ---------------------------------------------------------------------
-- Cek hasil (jalankan terpisah bila perlu):
-- SELECT kelompok, COUNT(*), SUM(on_hand) FROM materials GROUP BY kelompok ORDER BY 1;
-- SELECT status, COUNT(*) FROM v_material_stock GROUP BY status;
-- SELECT * FROM v_inventory_value;
-- ---------------------------------------------------------------------
