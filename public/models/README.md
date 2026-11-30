# Model 3D FAKELAB (GLB)

**Status: belum ada file GLB.** Letakkan file di folder ini dengan nama persis:
`tshirt.glb`, `polo.glb`, `kemeja.glb`, `hoodie.glb`, `jacket.glb`, `pants.glb`, `cap.glb`, `totebag.glb`, `tumbler.glb`.

Sampai file tersedia, viewer memakai bentuk placeholder dan menampilkan peringatan (bukan gambar palsu).

## Persyaratan tiap model
- Format GLB (binary glTF 2.0), idealnya < 3 MB, dikompresi (Draco/meshopt).
- Satu mesh kain utama dengan **UV map tanpa overlap**; sisi depan dan belakang punya area UV terpisah.
- Material `MeshStandardMaterial` (PBR). Warna kain dikontrol lewat `material.color`.
- Skala dan pivot bebas; aplikasi memusatkan dan menormalkan ukuran otomatis.
- **Print zone** (dipakai Phase 3): `front_chest`, `left_chest`, `back_a3`, `left_sleeve`.
  Beri nama mesh/node atau simpan koordinat UV tiap zona di `extras` glTF.
- Menghadap +Z untuk tampak depan.

## Cadangan placeholder (Phase 3)
Jika GLB tidak ditemukan, viewer memakai siluet bertebal prosedural (`placeholderGeometry.ts`) dan menampilkan peringatan.
Placeholder ini hanya untuk menguji rotasi, warna kain, dan penempatan artwork; bentuknya **bukan** pakaian realistis.
Artwork ditempel dengan `DecalGeometry` pada mesh terbesar di model, jadi GLB asli tidak wajib punya UV khusus.
Titik jangkar area cetak ada di `ArtworkTexture.tsx` (`anchors`) dan perlu disetel ulang untuk GLB asli.
