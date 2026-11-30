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

// Titik jangkar (u,v 0–1 pada bounding box model, dilihat dari sisi depan model). Perkiraan; sesuaikan dengan GLB asli.
const anchors: Record<PrintArea, { u: number; v: number; back: boolean }> = {
  front_chest: { u: 0.5, v: 0.72, back: false },
  left_chest: { u: 0.66, v: 0.74, back: false },
  back_a3: { u: 0.5, v: 0.68, back: true },
  left_sleeve: { u: 0.9, v: 0.77, back: false },
}
const vOverride: Partial<Record<ProductCategory, number>> = { headwear: 0.5, pants: 0.62, totebag: 0.45, tumbler: 0.5 }
const refWidthCm: Record<ProductCategory, number> = {
  tshirt: 56, polo: 56, kemeja: 58, hoodie: 62, outerwear: 62, pants: 50, headwear: 22, totebag: 38, tumbler: 11, // tumbler: lebar tampak depan, bukan diameter asli
}

function mainMesh(root: THREE.Object3D): THREE.Mesh | null {
  let best: THREE.Mesh | null = null
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && (!best || m.geometry.attributes.position.count > best.geometry.attributes.position.count)) best = m
  })
  return best
}

/** Proyeksi artwork PNG ke permukaan model memakai DecalGeometry (tanpa butuh UV khusus). Hanya mesh utama yang dilapisi. */
export default function ArtworkTexture({ root, category, ...a }: ArtworkProps & { root: THREE.Object3D; category: ProductCategory }) {
  const tex = useTexture(a.url)
  useEffect(() => { tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true }, [tex])
  useEffect(() => () => { useTexture.clear(a.url); tex.dispose() }, [a.url, tex])

  const decal = useMemo(() => {
    const mesh = mainMesh(root)
    if (!mesh) return null
    root.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    const an = anchors[a.area]
    const sign = an.back ? -1 : 1
    const px = box.min.x + (an.u + sign * a.transform.x * 0.25) * size.x
    const py = box.min.y + ((vOverride[category] && (a.area === 'front_chest' || ['totebag', 'tumbler'].includes(category)) ? vOverride[category]! : an.v) + a.transform.y * 0.25) * size.y

    const ray = new THREE.Raycaster(new THREE.Vector3(px, py, an.back ? box.min.z - 1 : box.max.z + 1), new THREE.Vector3(0, 0, an.back ? 1 : -1))
    const hit = ray.intersectObject(mesh, false)[0]
    const point = hit?.point ?? new THREE.Vector3(px, py, an.back ? box.min.z : box.max.z)

    // "contain": pertahankan rasio gambar di dalam area cetak
    const img = tex.image as { width: number; height: number }
    const ratio = img.width / img.height
    const upc = size.x / refWidthCm[category]
    let w = a.sizeCm.w, h = a.sizeCm.h
    if (ratio > w / h) h = w / ratio; else w = h * ratio
    const dims = new THREE.Vector3(w * upc * a.transform.scale, h * upc * a.transform.scale, size.z + 0.4)

    const geo = new DecalGeometry(mesh, point, new THREE.Euler(0, an.back ? Math.PI : 0, 0), dims)
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 0.9 })
    return new THREE.Mesh(geo, mat)
  }, [root, tex, category, a.area, a.sizeCm.w, a.sizeCm.h, a.transform.x, a.transform.y, a.transform.scale])

  useEffect(() => () => { if (decal) { decal.geometry.dispose(); (decal.material as THREE.Material).dispose() } }, [decal])
  return decal ? <primitive object={decal} /> : null
}
