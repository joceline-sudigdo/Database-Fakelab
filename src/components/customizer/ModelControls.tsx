'use client'
import { RefreshCcw, RotateCw, Shirt } from 'lucide-react'

interface Props { onFront: () => void; onBack: () => void; onReset: () => void; autoRotate: boolean; onToggleAuto: () => void }

export default function ModelControls({ onFront, onBack, onReset, autoRotate, onToggleAuto }: Props) {
  return (
    <div className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 gap-1 rounded-lg border border-border bg-background/90 p-1 backdrop-blur" role="toolbar" aria-label="Kontrol tampilan 3D">
      <button className="btn btn-outline px-3 py-1.5" onClick={onFront} aria-label="Tampak depan" title="Tampak depan"><Shirt className="h-4 w-4" /> <span className="hidden sm:inline">Depan</span></button>
      <button className="btn btn-outline px-3 py-1.5" onClick={onBack} aria-label="Tampak belakang" title="Tampak belakang"><Shirt className="h-4 w-4 -scale-x-100" /> <span className="hidden sm:inline">Belakang</span></button>
      <button className="btn btn-outline px-3 py-1.5" onClick={onReset} aria-label="Atur ulang kamera" title="Atur ulang kamera"><RefreshCcw className="h-4 w-4" /> <span className="hidden sm:inline">Atur ulang</span></button>
      <button className={`btn px-3 py-1.5 ${autoRotate ? 'btn-primary' : 'btn-outline'}`} onClick={onToggleAuto} aria-pressed={autoRotate} aria-label="Putar otomatis" title="Putar otomatis">
        <RotateCw className="h-4 w-4" /> <span className="hidden sm:inline">Putar otomatis</span>
      </button>
    </div>
  )
}
