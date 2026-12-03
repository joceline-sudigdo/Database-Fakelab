'use client'
import { useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { buildPlaceholderGeometry } from './placeholderGeometry'
import type { ProductCategory } from '@/types'

interface Props { url: string; color: string; onRoot?: (o: THREE.Object3D) => void }

/** Memuat GLB nyata. Melempar error jika file tidak ada/rusak (ditangkap boundary di ThreeDViewer). */
export default function ApparelModel({ url, color, onRoot }: Props) {
  const { scene } = useGLTF(url)
  const { root, materials } = useMemo(() => {
    const root = scene.clone(true)
    const materials: THREE.MeshStandardMaterial[] = []
    const lights: THREE.Object3D[] = []
    root.traverse((o) => {
      // Lampu/kamera bawaan file (mis. hasil TRELLIS) dibuang; pencahayaan diatur viewer.
      if ((o as THREE.Light).isLight || (o as THREE.Camera).isCamera) { lights.push(o); return }
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      // GLB tanpa normal (mis. TRELLIS) tampil flat-shaded dan membuat DecalGeometry error: hitung normal halus.
      if (!m.geometry.attributes.normal) { m.geometry = m.geometry.clone(); m.geometry.computeVertexNormals() }
      const mat = (m.material as THREE.MeshStandardMaterial).clone()
      mat.flatShading = false
      // Generator AI sering mengekspor metallic = 1 sehingga kain tampak gelap seperti logam.
      mat.metalness = 0; mat.roughness = 0.9
      // Kain hanya satu lapis permukaan: tanpa DoubleSide bagian dalam kerah/lengan tampak bolong dari luar.
      mat.side = THREE.DoubleSide
      m.material = mat; m.castShadow = true; m.receiveShadow = true
      materials.push(mat)
    })
    lights.forEach((l) => l.removeFromParent())
    const box = new THREE.Box3().setFromObject(root)
    const size = box.getSize(new THREE.Vector3())
    root.scale.setScalar(1.7 / Math.max(size.x, size.y, size.z || 1)) // sedikit lebih kecil agar tidak tertutup tombol viewer
    box.setFromObject(root)
    root.position.sub(box.getCenter(new THREE.Vector3()))
    root.updateMatrixWorld(true)
    return { root, materials }
  }, [scene])

  useEffect(() => { materials.forEach((m) => m.color.set(color)) }, [materials, color])
  useEffect(() => { onRoot?.(root) }, [root, onRoot])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return <primitive object={root} />
}

export function PlaceholderApparel({ category, color, onRoot }: { category: ProductCategory; color: string; onRoot?: (o: THREE.Object3D) => void }) {
  const mesh = useMemo(() => {
    const m = new THREE.Mesh(buildPlaceholderGeometry(category), new THREE.MeshStandardMaterial({ color, roughness: 0.95 }))
    m.castShadow = true; m.receiveShadow = true; m.updateMatrixWorld(true)
    return m
  }, [category]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { (mesh.material as THREE.MeshStandardMaterial).color.set(color) }, [mesh, color])
  useEffect(() => { onRoot?.(mesh) }, [mesh, onRoot])
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose() }, [mesh])
  return <primitive object={mesh} />
}
