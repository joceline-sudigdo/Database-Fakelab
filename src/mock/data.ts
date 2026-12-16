// DATA MOCK — ganti dengan respons REST API nanti. Jangan di-hardcode di komponen halaman.
import type { DiscountTier, Fabric, PortfolioItem, PrintSizeOption, PrintTechnique, Product, ProductCategory, StoreSettings, User } from '@/types'

const APPAREL: ProductCategory[] = ['tshirt', 'polo', 'kemeja', 'hoodie', 'outerwear', 'pants']
const KAIN: ProductCategory[] = [...APPAREL, 'headwear', 'totebag']

export const mockProducts: Product[] = [
  { id: 'p-tshirt', nama: 'Kaos Oversize Boxy', kategori: 'tshirt', deskripsi: 'Kaos potongan boxy untuk produksi custom.', hargaDasar: 65000, minimalOrder: 12, estimasiProduksiHari: 14, gambar: '/images/tshirt.jpg', modelUrl: '/models/tshirt.glb', stok: 240, stokMinimum: 50 },
  { id: 'p-polo', nama: 'Polo Shirt Lacoste', kategori: 'polo', deskripsi: 'Polo kerah rib, cocok untuk seragam kantor dan komunitas.', hargaDasar: 85000, minimalOrder: 12, estimasiProduksiHari: 14, gambar: '/images/polo.jpg', modelUrl: '/models/polo.glb', stok: 120, stokMinimum: 30 },
  { id: 'p-kemeja', nama: 'Kemeja PDH Lengan Panjang', kategori: 'kemeja', deskripsi: 'Kemeja drill untuk seragam organisasi dan PDH.', hargaDasar: 135000, minimalOrder: 12, estimasiProduksiHari: 18, gambar: '/images/kemeja.jpg', modelUrl: '/models/kemeja.glb', stok: 60, stokMinimum: 20 },
  { id: 'p-hoodie', nama: 'Hoodie Pullover', kategori: 'hoodie', deskripsi: 'Hoodie fleece dengan kantong kanguru.', hargaDasar: 160000, minimalOrder: 12, estimasiProduksiHari: 18, gambar: '/images/hoodie.jpg', modelUrl: '/models/hoodie.glb', stok: 70, stokMinimum: 20 },
  { id: 'p-jacket', nama: 'Jaket Coach', kategori: 'outerwear', deskripsi: 'Jaket coach ringan, siap sablon dada dan punggung.', hargaDasar: 150000, minimalOrder: 12, estimasiProduksiHari: 21, gambar: '/images/jacket.jpg', modelUrl: '/models/jacket.glb', stok: 60, stokMinimum: 20 },
  { id: 'p-pants', nama: 'Celana Panjang Cargo', kategori: 'pants', deskripsi: 'Celana cargo dengan opsi sablon paha.', hargaDasar: 120000, minimalOrder: 12, estimasiProduksiHari: 18, gambar: '/images/pants.jpg', modelUrl: '/models/pants.glb', stok: 25, stokMinimum: 30 },
  { id: 'p-cap', nama: 'Topi Baseball 6 Panel', kategori: 'headwear', deskripsi: 'Topi 6 panel dengan area sablon depan.', hargaDasar: 45000, minimalOrder: 12, estimasiProduksiHari: 12, gambar: '/images/cap.jpg', modelUrl: '/models/cap.glb', stok: 90, stokMinimum: 30 },
  { id: 'p-totebag', nama: 'Totebag Kanvas', kategori: 'totebag', deskripsi: 'Totebag kanvas tebal untuk merchandise event.', hargaDasar: 30000, minimalOrder: 24, estimasiProduksiHari: 10, gambar: '/images/totebag.jpg', modelUrl: '/models/totebag.glb', stok: 200, stokMinimum: 50 },
  { id: 'p-tumbler', nama: 'Tumbler Stainless 500 ml', kategori: 'tumbler', deskripsi: 'Tumbler stainless double wall, cetak keliling atau satu sisi.', hargaDasar: 55000, minimalOrder: 24, estimasiProduksiHari: 10, gambar: '/images/tumbler.jpg', modelUrl: '/models/tumbler.glb', stok: 150, stokMinimum: 40 },
]

// Tiap kategori punya 2–4 pilihan bahan. Harga tambahan relatif terhadap harga dasar produk (nilai mock).
export const mockFabrics: Fabric[] = [
  // Kaos
  { id: 'f-24s', nama: 'Cotton Combed 24s', tambahan: 0, deskripsi: 'Halus, adem, bahan standar.', kategori: ['tshirt'] },
  { id: 'f-30s', nama: 'Cotton Combed 30s', tambahan: -3000, deskripsi: 'Lebih tipis dan ringan, nyaman untuk cuaca panas.', kategori: ['tshirt'] },
  { id: 'f-16s', nama: 'Heavyweight Cotton 16s', tambahan: 12000, deskripsi: 'Tebal, jatuh kaku, cocok untuk boxy fit.', kategori: ['tshirt'] },
  { id: 'f-cvc', nama: 'CVC 24s (Katun-Poliester)', tambahan: -5000, deskripsi: 'Campuran katun & poliester, tidak mudah melar.', kategori: ['tshirt'] },
  // Polo
  { id: 'f-lacoste', nama: 'Lacoste Cotton (Pique)', tambahan: 0, deskripsi: 'Tekstur pori khas polo, adem dan menyerap keringat.', kategori: ['polo'] },
  { id: 'f-lacoste-cvc', nama: 'Lacoste CVC', tambahan: -5000, deskripsi: 'Campuran katun-poliester, warna awet dan tidak mudah kusut.', kategori: ['polo'] },
  { id: 'f-lacoste-pe', nama: 'Lacoste PE', tambahan: -12000, deskripsi: 'Poliester ekonomis untuk seragam event jumlah besar.', kategori: ['polo'] },
  // Kemeja
  { id: 'f-drill', nama: 'Drill American', tambahan: 0, deskripsi: 'Kain kokoh untuk kemeja PDH dan celana.', kategori: ['kemeja', 'pants'] },
  { id: 'f-oxford', nama: 'Oxford', tambahan: 8000, deskripsi: 'Anyaman rapi, kesan formal, nyaman dipakai seharian.', kategori: ['kemeja'] },
  { id: 'f-tropical', nama: 'Tropical', tambahan: -6000, deskripsi: 'Ringan dan jatuh, umum untuk seragam kantor.', kategori: ['kemeja'] },
  // Hoodie & jaket
  { id: 'f-fleece', nama: 'Heavy Fleece 330 GSM', tambahan: 35000, deskripsi: 'Tebal dan hangat untuk hoodie dan jaket.', kategori: ['hoodie', 'outerwear'] },
  { id: 'f-cotton-fleece', nama: 'Cotton Fleece 280 GSM', tambahan: 20000, deskripsi: 'Bagian dalam berbulu halus, hangat tapi tidak terlalu tebal.', kategori: ['hoodie'] },
  { id: 'f-baby-terry', nama: 'Baby Terry', tambahan: 10000, deskripsi: 'Bagian dalam bertekstur handuk, cocok untuk cuaca tropis.', kategori: ['hoodie'] },
  { id: 'f-taslan', nama: 'Taslan Waterproof', tambahan: 10000, deskripsi: 'Ringan dan tahan cipratan air untuk jaket.', kategori: ['outerwear'] },
  { id: 'f-parasut', nama: 'Parasut', tambahan: 0, deskripsi: 'Ringan, cepat kering, populer untuk jaket coach.', kategori: ['outerwear'] },
  // Celana & topi
  { id: 'f-twill', nama: 'Cotton Twill', tambahan: 0, deskripsi: 'Kain tebal untuk topi dan celana.', kategori: ['headwear', 'pants'] },
  { id: 'f-chino', nama: 'Chino Stretch', tambahan: 15000, deskripsi: 'Sedikit elastis, nyaman untuk bergerak.', kategori: ['pants'] },
  { id: 'f-rafel', nama: 'Rafel', tambahan: -5000, deskripsi: 'Kain ekonomis untuk topi event.', kategori: ['headwear'] },
  { id: 'f-mesh', nama: 'Twill + Jaring (Trucker)', tambahan: 5000, deskripsi: 'Panel depan twill, belakang jaring agar sirkulasi udara lancar.', kategori: ['headwear'] },
  // Totebag
  { id: 'f-canvas', nama: 'Kanvas 12 oz', tambahan: 0, deskripsi: 'Kanvas tebal, kuat menahan beban.', kategori: ['totebag'] },
  { id: 'f-drill-bag', nama: 'Drill', tambahan: -4000, deskripsi: 'Lebih tipis dari kanvas, tetap kuat untuk pemakaian harian.', kategori: ['totebag'] },
  { id: 'f-blacu', nama: 'Blacu', tambahan: -8000, deskripsi: 'Kain tipis ekonomis untuk goodie bag.', kategori: ['totebag'] },
  { id: 'f-spunbond', nama: 'Spunbond', tambahan: -15000, deskripsi: 'Kain non-woven paling ekonomis untuk seminar.', kategori: ['totebag'] },
  // Tumbler
  { id: 'f-stainless', nama: 'Stainless Steel 304', tambahan: 0, deskripsi: 'Double wall, menjaga suhu minuman.', kategori: ['tumbler'] },
  { id: 'f-aluminium', nama: 'Aluminium', tambahan: -8000, deskripsi: 'Ringan, satu lapis, cocok untuk botol olahraga.', kategori: ['tumbler'] },
  { id: 'f-tritan', nama: 'Plastik Tritan (BPA free)', tambahan: -15000, deskripsi: 'Ringan, bening, aman untuk minuman.', kategori: ['tumbler'] },
]

export const mockTechniques: PrintTechnique[] = [
  { id: 't-plastisol', nama: 'Plastisol', tambahan: 0, deskripsi: 'Tinta tebal, warna pekat, tahan lama.', kategori: KAIN },
  { id: 't-dtf', nama: 'DTF Industrial HD', tambahan: 5000, deskripsi: 'Detail tinggi, full color.', kategori: KAIN },
  { id: 't-discharge', nama: 'Discharge', tambahan: 4000, deskripsi: 'Tinta meresap, hasil lembut seperti tanpa lapisan.', kategori: ['tshirt', 'polo', 'hoodie'] },
  { id: 't-hd3d', nama: 'High Density 3D', tambahan: 8000, deskripsi: 'Tinta timbul bertekstur 3D.', kategori: KAIN },
  { id: 't-bordir', nama: 'Bordir', tambahan: 12000, deskripsi: 'Desain dijahit dengan benang, kesan premium.', kategori: ['polo', 'kemeja', 'hoodie', 'outerwear', 'headwear'] },
  { id: 't-uv', nama: 'UV Print', tambahan: 10000, deskripsi: 'Cetak full color langsung di permukaan keras.', kategori: ['tumbler'] },
  { id: 't-laser', nama: 'Laser Engraving', tambahan: 7000, deskripsi: 'Grafir permanen di logam, satu warna.', kategori: ['tumbler'] },
]

// Tambahan ukuran sablon: nilai mock, belum ditentukan di brief — konfirmasi ke pemilik.
export const mockPrintSizes: PrintSizeOption[] = [
  { id: 'A3', label: 'A3', cm: '30 × 42 cm', tambahan: 10000 },
  { id: 'A4', label: 'A4', cm: '21 × 30 cm', tambahan: 5000 },
  { id: 'A5', label: 'A5', cm: '15 × 21 cm', tambahan: 2000 },
  { id: 'LOGO', label: 'LOGO', cm: '10 × 10 cm', tambahan: 0 },
]

export const mockDiscountTiers: DiscountTier[] = [
  { minQty: 12, persen: 10 },
  { minQty: 50, persen: 20 },
  { minQty: 100, persen: null, catatan: 'Vendor Pabrik — hubungi kami untuk negosiasi harga.' },
]

// biayaFilm: nilai mock, konfirmasi ke pemilik.
export const mockSettings: StoreSettings = { biayaFilm: 150000, gratisFilmMinQty: 24, minimalOrder: 12 }

export const mockUsers: (User & { password: string })[] = [
  { id: 'u1', nama: 'Budi Pelanggan', email: 'customer@fakelab.test', password: 'customer123', role: 'customer', aktif: true },
  { id: 'u2', nama: 'Sari Admin', email: 'admin@fakelab.test', password: 'admin123', role: 'admin', aktif: true },
  { id: 'u3', nama: 'Pak Owner', email: 'owner@fakelab.test', password: 'owner123', role: 'owner', aktif: true },
]

// Gambar produksi asli belum tersedia: `gambar` kosong → UI menampilkan ilustrasi placeholder.
export const mockPortfolio: PortfolioItem[] = [
  { id: 'pf1', judul: 'Merch Tur Band Garasi', teknik: 'Plastisol', bahan: 'Heavyweight Cotton 16s', jumlah: 240, kategori: 'tshirt', warna: '#1d1f24' },
  { id: 'pf2', judul: 'Seragam Komunitas Sepeda', teknik: 'DTF Industrial HD', bahan: 'Cotton Combed 24s', jumlah: 120, kategori: 'tshirt', warna: '#3b5b8c', gambar: '/images/tshirt-stack.jpg' },
  { id: 'pf3', judul: 'Topi Kedai Kopi Lokal', teknik: 'High Density 3D', bahan: 'Cotton Twill', jumlah: 60, kategori: 'headwear', warna: '#8a6a3f' },
  { id: 'pf4', judul: 'Jaket Angkatan Kampus', teknik: 'Plastisol', bahan: 'Heavy Fleece 330 GSM', jumlah: 90, kategori: 'outerwear', warna: '#2f4a3a' },
  { id: 'pf5', judul: 'Totebag Seminar Nasional', teknik: 'Plastisol', bahan: 'Kanvas 12 oz', jumlah: 300, kategori: 'totebag', warna: '#e8e2d6' },
  { id: 'pf6', judul: 'Tumbler Gathering Kantor', teknik: 'Laser Engraving', bahan: 'Stainless Steel 304', jumlah: 150, kategori: 'tumbler', warna: '#1f3a5f' },
]
