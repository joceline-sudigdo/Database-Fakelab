'use client'
import { useEffect, useMemo } from 'react'
import { useTexture } from '@react-three/drei'
import * as THREE from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import type { PrintArea, ProductCategory } from '@/types'

export interface ArtworkProps {
  url: string; area: PrintArea; sizeCm: { w: number; h: number }
  transform: { x: number; y: number; scale: number }
}

type Dir = 'front' | 'back' | 'side'
type Anchor = { u: number; v: number; dir: Dir }

/**
 * Titik tengah area cetak (u,v 0–1 pada bounding box model, dilihat dari depan; v=0 bawah, v=1 atas).
 * GLB: diukur dari model kaos TRELLIS (public/models/tshirt.glb): leher depan ±v 0.92, ketiak ±v 0.40,
 * badan ±63% lebar bbox (sisanya lengan). Model atasan lain dengan proporsi mirip memakai titik yang sama.
 * Placeholder: titik lama untuk siluet extrude.
 */
const anchorsGlb: Record<PrintArea, Anchor> = {
  front_chest: { u: 0.5, v: 0.69, dir: 'front' },   // pusat A4 ±22 cm di bawah kerah
  left_chest: { u: 0.61, v: 0.79, dir: 'front' },   // dada kiri pemakai = sisi kanan layar
  back_a3: { u: 0.5, v: 0.66, dir: 'back' },        // pusat A3 ±28 cm di bawah kerah belakang
  left_sleeve: { u: 0.5, v: 0.6, dir: 'side' },     // permukaan luar lengan kiri (sisi +X)
}
/**
 * Titik khusus per model GLB yang proporsinya berbeda dari kaos.
 * kemeja.glb: model CLO3D pose-A (lengan menyerong), satuan cm asli. Kerah depan ±v 0.93, bahu ±v 0.85,
 * lebar bbox 116 cm didominasi lengan, jadi dada kiri hanya ±10 cm dari tengah (u 0.59).
 */
const anchorsGlbByCategory: Partial<Record<ProductCategory, Partial<Record<PrintArea, Anchor>>>> = {
  kemeja: {
    front_chest: { u: 0.5, v: 0.65, dir: 'front' },
    left_chest: { u: 0.586, v: 0.74, dir: 'front' },
    back_a3: { u: 0.5, v: 0.62, dir: 'back' },
    left_sleeve: { u: 0.5, v: 0.72, dir: 'side' },
  },
}
const anchorsPlaceholder: Record<PrintArea, Anchor> = {
  front_chest: { u: 0.5, v: 0.72, dir: 'front' },
  left_chest: { u: 0.66, v: 0.74, dir: 'front' },
  back_a3: { u: 0.5, v: 0.68, dir: 'back' },
  left_sleeve: { u: 0.9, v: 0.77, dir: 'front' },
}
const vOverride: Partial<Record<ProductCategory, number>> = { headwear: 0.5, pants: 0.62, totebag: 0.45, tumbler: 0.5 }

/** Kategori atasan: skala cm diukur dari lebar badan di bagian bawah (tanpa lengan). */
const tops: ProductCategory[] = ['tshirt', 'polo', 'kemeja', 'hoodie', 'outerwear']
/** Lebar acuan dalam cm. Atasan: lebar badan (flat lay). Lainnya: lebar bounding box tampak depan. */
const refWidthCm: Record<ProductCategory, number> = {
  // kemeja: ujung bawah melengkung (shirttail) sehingga pita keliman terukur ±40 cm, bukan lebar badan penuh.
  tshirt: 56, polo: 52, kemeja: 40, hoodie: 60, outerwear: 60, pants: 50, headwear: 22, totebag: 38, tumbler: 11,
}

function mainMesh(root: THREE.Object3D): THREE.Mesh | null {
  let best: THREE.Mesh | null = null
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && (!best || m.geometry.attributes.position.count > best.geometry.attributes.position.count)) best = m
  })
  return best
}

/** Lebar badan (world units) diukur dari vertex di pita 5–15% tinggi model, yaitu area keliman bawah. */
function bodyWidth(mesh: THREE.Mesh, box: THREE.Box3): number | null {
  const pos = mesh.geometry.attributes.position
  const h = box.max.y - box.min.y
  const lo = box.min.y + h * 0.05, hi = box.min.y + h * 0.15
  const v = new THREE.Vector3()
  let min = Infinity, max = -Infinity
  for (let i = 0; i < pos.count; i += 2) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld)
    if (v.y < lo || v.y > hi) continue
    if (v.x < min) min = v.x
    if (v.x > max) max = v.x
  }
  return max > min ? max - min : null
}

/** Proyeksi artwork ke permukaan model memakai DecalGeometry (tidak butuh UV khusus). Hanya mesh utama yang dilapisi. */
export default function ArtworkTexture({ root, category, placeholder = false, ...a }: ArtworkProps & { root: THREE.Object3D; category: ProductCategory; placeholder?: boolean }) {
  const tex = useTexture(a.url)
  useEffect(() => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true }, [tex])
  useEffect(() => () => { useTexture.clear(a.url); tex.dispose() }, [a.url, tex])

  const decal = useMemo(() => {
    const mesh = mainMesh(root)
    if (!mesh) return null
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const an = placeholder ? anchorsPlaceholder[a.area] : anchorsGlbByCategory[category]?.[a.area] ?? anchorsGlb[a.area]
    // Proyeksi samping hanya untuk lengan atasan; produk lain tetap dari depan.
    const dir: Dir = an.dir === 'side' && !tops.includes(category) ? 'front' : an.dir

    // Skala cm → world unit
    const body = tops.includes(category) ? bodyWidth(mesh, box) : null
    const upc = (body ?? size.x) / refWidthCm[category]

    // Titik bidik + arah sinar
    const baseV = vOverride[category] && (a.area === 'front_chest' || ['totebag', 'tumbler'].includes(category)) ? vOverride[category]! : an.v
    const py = box.min.y + (baseV + a.transform.y * 0.25) * size.y
    let origin: THREE.Vector3, rayDir: THREE.Vector3, rot: THREE.Euler, depth: number
    if (dir === 'side') {
      // Lengan kiri pemakai ada di sisi +X; proyeksi dari samping. Geser x-transform = maju/mundur di lengan.
      const pz = center.z + a.transform.x * 0.25 * size.z
      origin = new THREE.Vector3(box.max.x + 1, py, pz); rayDir = new THREE.Vector3(-1, 0, 0)
      rot = new THREE.Euler(0, Math.PI / 2, 0); depth = size.x * 0.15
    } else {
      const back = dir === 'back'
      const px = box.min.x + (an.u + (back ? -1 : 1) * a.transform.x * 0.25) * size.x
      origin = new THREE.Vector3(px, py, back ? box.min.z - 1 : box.max.z + 1); rayDir = new THREE.Vector3(0, 0, back ? 1 : -1)
      rot = new THREE.Euler(0, back ? Math.PI : 0, 0)
      // Kedalaman terbatas agar cetakan depan tidak tembus ke permukaan belakang (dan sebaliknya).
      depth = placeholder ? size.z + 0.4 : size.z * 0.45
    }
    const hit = new THREE.Raycaster(origin, rayDir).intersectObject(mesh, false)[0]
    const point = hit?.point ?? origin.clone().addScaledVector(rayDir, 1)

    // "contain": pertahankan rasio gambar di dalam area cetak
    const img = tex.image as { width: number; height: number }
    const ratio = img.width / img.height
    let w = a.sizeCm.w, h = a.sizeCm.h
    if (ratio > w / h) h = w / ratio; else w = h * ratio
    const dims = new THREE.Vector3(w * upc * a.transform.scale, h * upc * a.transform.scale, depth)

    const geo = new DecalGeometry(mesh, point, rot, dims)
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9 })
    return new THREE.Mesh(geo, mat)
  }, [root, tex, category, placeholder, a.area, a.sizeCm.w, a.sizeCm.h, a.transform.x, a.transform.y, a.transform.scale])

  useEffect(() => () => { if (decal) { decal.geometry.dispose(); (decal.material as THREE.Material).dispose() } }, [decal])
  return decal ? <primitive object={decal} /> : null
}
