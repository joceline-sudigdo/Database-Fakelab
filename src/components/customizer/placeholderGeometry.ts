import * as THREE from 'three'
import type { ProductCategory } from '@/types'

// PLACEHOLDER: siluet bertebal, BUKAN model produk realistis. Ganti dengan GLB asli (lihat public/models/README.md).
const outlines: Record<Exclude<ProductCategory, 'tumbler'>, [number, number][]> = {
  tshirt: [[30,18],[42,14],[46,20],[50,23],[54,20],[58,14],[70,18],[90,34],[80,46],[72,40],[72,86],[28,86],[28,40],[20,46],[10,34]],
  polo: [[30,18],[42,12],[46,22],[50,30],[54,22],[58,12],[70,18],[90,34],[80,46],[72,40],[72,86],[28,86],[28,40],[20,46],[10,34]],
  kemeja: [[32,14],[44,10],[50,22],[56,10],[68,14],[94,66],[86,72],[72,44],[72,90],[28,90],[28,44],[14,72],[6,66]],
  hoodie: [[30,20],[38,8],[50,4],[62,8],[70,20],[92,70],[84,76],[72,46],[72,88],[28,88],[28,46],[16,76],[8,70]],
  outerwear: [[32,16],[44,12],[50,20],[56,12],[68,16],[92,40],[86,78],[74,76],[72,90],[28,90],[26,76],[14,78],[8,40]],
  pants: [[30,12],[70,12],[74,90],[56,90],[50,40],[44,90],[26,90]],
  headwear: [[18,64],[20,44],[30,32],[52,26],[72,32],[82,48],[84,60],[97,64],[97,71],[84,71],[18,71]],
  totebag: [[24,34],[34,34],[36,12],[42,8],[58,8],[64,12],[66,34],[76,34],[80,92],[20,92]],
}

export function buildPlaceholderGeometry(cat: ProductCategory): THREE.BufferGeometry {
  if (cat === 'tumbler') {
    // Silinder dengan tutup sedikit lebih kecil: menguji desain di permukaan lengkung.
    const profile = [[0, -0.95], [0.36, -0.95], [0.4, -0.9], [0.4, 0.62], [0.34, 0.7], [0.34, 0.95], [0, 0.95]]
      .map(([x, y]) => new THREE.Vector2(x, y))
    const g = new THREE.LatheGeometry(profile, 48)
    g.computeVertexNormals()
    return g
  }
  const pts = outlines[cat].map(([x, y]) => new THREE.Vector2((x - 50) / 50, (50 - y) / 50))
  const depth = cat === 'headwear' ? 0.5 : cat === 'totebag' ? 0.08 : 0.22
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.04, bevelSegments: 3 })
  g.translate(0, 0, -depth / 2)
  g.computeVertexNormals()
  return g
}
