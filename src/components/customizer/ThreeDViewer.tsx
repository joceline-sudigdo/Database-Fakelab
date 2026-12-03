'use client'
import { Component, Suspense, forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import { Canvas, useThree } from '@react-three/fiber'
import { ContactShadows, Html, OrbitControls, useProgress } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import type * as THREE from 'three'
import { Info } from 'lucide-react'
import ApparelModel, { PlaceholderApparel } from './ApparelModel'
import ArtworkTexture, { type ArtworkProps } from './ArtworkTexture'
import ModelControls from './ModelControls'
import { isLowPowerDevice, isWebGLAvailable } from '@/utils/webgl'
import type { ProductCategory, ViewSide } from '@/types'

export interface ViewerHandle { setView: (s: ViewSide) => void; exportPng: () => Promise<Blob | null> }

class Boundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { err: boolean }> {
  state = { err: false }
  static getDerivedStateFromError() { return { err: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.err ? this.props.fallback : this.props.children }
}

const Loader = () => { const { progress } = useProgress(); return <Html center><span className="label-tech">Memuat {Math.round(progress)}%</span></Html> }

function Bridge({ apiRef }: { apiRef: React.MutableRefObject<{ gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null> }) {
  const { gl, scene, camera } = useThree()
  useEffect(() => { apiRef.current = { gl, scene, camera } }, [gl, scene, camera, apiRef])
  return null
}

interface Props { modelUrl: string; category: ProductCategory; color: string; artwork?: ArtworkProps; className?: string }

const ThreeDViewer = forwardRef<ViewerHandle, Props>(function ThreeDViewer({ modelUrl, category, color, artwork, className = '' }, ref) {
  const controls = useRef<OrbitControlsImpl | null>(null)
  const bridge = useRef<{ gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera } | null>(null)
  const [auto, setAuto] = useState(false)
  const [root, setRoot] = useState<THREE.Object3D | null>(null)
  const [usingPlaceholder, setUsingPlaceholder] = useState(false)
  const [webgl] = useState(isWebGLAvailable)
  const [low] = useState(isLowPowerDevice)
  const onRoot = useCallback((o: THREE.Object3D) => setRoot(o), [])
  // Cek dulu apakah file GLB ada, supaya model yang belum tersedia langsung memakai placeholder tanpa error.
  const [modelOk, setModelOk] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    setUsingPlaceholder(false); setRoot(null); setModelOk(null)
    fetch(modelUrl, { method: 'HEAD' })
      .then((r) => r.ok && !(r.headers.get('content-type') ?? '').includes('text/html'))
      .catch(() => false)
      .then((ok) => { if (!alive) return; setModelOk(ok); if (!ok) setUsingPlaceholder(true) })
    return () => { alive = false }
  }, [modelUrl])

  const goTo = (a: number) => { controls.current?.setAzimuthalAngle(a); controls.current?.update() }
  useImperativeHandle(ref, () => ({
    setView: (s) => goTo(s === 'front' ? 0 : Math.PI),
    exportPng: () => new Promise((res) => {
      const b = bridge.current
      if (!b) return res(null)
      b.gl.render(b.scene, b.camera)
      b.gl.domElement.toBlob((blob) => res(blob), 'image/png')
    }),
  }))

  if (!webgl) return (
    <div className={`panel grid place-items-center p-8 text-center ${className}`}>
      <p className="max-w-sm text-sm text-muted-foreground">Browser Anda tidak mendukung WebGL, sehingga pratinjau 3D tidak dapat ditampilkan. Coba browser lain atau perbarui driver grafis.</p>
    </div>
  )

  return (
    <div className={`panel relative overflow-hidden bg-background bg-grid ${className}`}>
      {/* Bingkai "meja cetak": label kamera + tanda registrasi di sudut */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between border-b border-border bg-card/90 px-3 py-2">
        <span className="label-tech"><span className="text-primary">■</span> Mockup 3D · {auto ? 'putar otomatis' : 'drag untuk memutar'}</span>
        <span className="stamp rotate-2 px-2 py-0.5 text-[9px]">CAD preview 3D</span>
      </div>
      {['left-3 top-14 border-l-2 border-t-2', 'right-3 top-14 border-r-2 border-t-2', 'left-3 bottom-16 border-b-2 border-l-2', 'right-3 bottom-16 border-b-2 border-r-2'].map((c) => (
        <span key={c} aria-hidden className={`pointer-events-none absolute z-10 h-5 w-5 border-primary/70 ${c}`} />
      ))}
      <Canvas shadows={!low} dpr={low ? [1, 1.25] : [1, 2]} camera={{ position: [0, 0, 4.2], fov: 35 }} gl={{ preserveDrawingBuffer: true, antialias: !low }}>
        <Bridge apiRef={bridge} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 4, 5]} intensity={1.4} castShadow={!low} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} />
        <Suspense fallback={<Loader />}>
          {modelOk === false && <PlaceholderApparel category={category} color={color} onRoot={onRoot} />}
          {modelOk && (
            <Boundary key={modelUrl} onError={() => setUsingPlaceholder(true)} fallback={<PlaceholderApparel category={category} color={color} onRoot={onRoot} />}>
              <ApparelModel url={modelUrl} color={color} onRoot={onRoot} />
            </Boundary>
          )}
          {root && artwork && <ArtworkTexture root={root} category={category} {...artwork} />}
          <ContactShadows position={[0, -1.05, 0]} opacity={0.4} scale={6} blur={2.4} far={2} />
        </Suspense>
        <OrbitControls ref={(c) => { controls.current = c as unknown as OrbitControlsImpl | null }} enablePan={false} enableDamping minDistance={2} maxDistance={7} autoRotate={auto} autoRotateSpeed={1.5} />
      </Canvas>
      {usingPlaceholder && (
        <p className="absolute left-3 top-12 z-10 flex max-w-[80%] items-start gap-2 border border-warning/50 bg-background/95 p-2 font-mono text-[10px] uppercase tracking-wider text-warning">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Model GLB belum tersedia. Memakai bentuk placeholder (bukan model produk realistis).
        </p>
      )}
      <ModelControls onFront={() => goTo(0)} onBack={() => goTo(Math.PI)} onReset={() => controls.current?.reset()} autoRotate={auto} onToggleAuto={() => setAuto((a) => !a)} />
    </div>
  )
})
export default ThreeDViewer
