'use client'
import { RefreshCcw, RotateCw, Shirt } from 'lucide-react'

interface Props { onFront: () => void; onBack: () => void; onReset: () => void; autoRotate: boolean; onToggleAuto: () => void }

export default function ModelControls({ onFront, onBack, onReset, autoRotate, onToggleAuto }: Props) {
  return (
    <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 gap-1 rounded-lg border border-border bg-background/90 p-1 backdrop-blur" role="toolbar" aria-label="Kontrol tampilan 3D">
      <button className="btn btn-outline px-3 py-1.5" onClick={onFront}><Shirt className="h-4 w-4" /> Depan</button>
      <button className="btn btn-outline px-3 py-1.5" onClick={onBack}><Shirt className="h-4 w-4 -scale-x-100" /> Belakang</button>
      <button className="btn btn-outline px-3 py-1.5" onClick={onReset}><RefreshCcw className="h-4 w-4" /> Atur ulang</button>
      <button className={`btn px-3 py-1.5 ${autoRotate ? 'btn-primary' : 'btn-outline'}`} onClick={onToggleAuto} aria-pressed={autoRotate}>
        <RotateCw className="h-4 w-4" /> Putar otomatis
      </button>
    </div>
  )
}
