'use client'
import { useRef, useState } from 'react'
import { FileWarning, Paperclip, Trash2, Upload } from 'lucide-react'
import { useCustomizerStore } from '@/stores/customizerStore'

const ALLOWED = ['png', 'ai', 'psd', 'cdr']
const MAX = 25 * 1024 * 1024
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]

export default function ArtworkUploader() {
  const { config, set, setArtworkFile } = useCustomizerStore()
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const art = config.artwork

  const clear = () => {
    if (art?.previewUrl) URL.revokeObjectURL(art.previewUrl)
    set({ artwork: undefined }); setArtworkFile(null); setError(null)
  }

  const onFile = (f: File) => {
    setError(null)
    const ext = f.name.split('.').pop()?.toLowerCase() ?? ''
    if (!ALLOWED.includes(ext)) return setError('Format tidak didukung. Gunakan PNG, AI, PSD, atau CDR.')
    if (f.size > MAX) return setError('Ukuran file melebihi 25 MB.')
    const r = new FileReader()
    r.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100))
    r.onerror = () => { setProgress(null); setError('File gagal dibaca. Coba unggah ulang.') }
    r.onload = () => {
      setProgress(null)
      const bytes = new Uint8Array(r.result as ArrayBuffer)
      if (ext === 'png' && !PNG_SIG.every((b, i) => bytes[i] === b)) return setError('File ini bukan PNG yang valid.')
      if (art?.previewUrl) URL.revokeObjectURL(art.previewUrl)
      const renderable = ext === 'png'
      set({ artwork: { fileName: f.name, mime: f.type || ext, previewUrl: renderable ? URL.createObjectURL(f) : undefined, renderable } })
      setArtworkFile(f) // file asli dipertahankan apa adanya
    }
    setProgress(0)
    r.readAsArrayBuffer(f)
  }

  return (
    <div className="space-y-3">
      <input ref={input} type="file" accept=".png,.ai,.psd,.cdr" className="sr-only" aria-label="Unggah artwork"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = '' }} />
      <button className="btn btn-outline w-full" onClick={() => input.current?.click()} disabled={progress !== null}>
        <Upload className="h-4 w-4" /> {art ? 'Ganti artwork' : 'Unggah artwork'}
      </button>
      <p className="font-mono text-xs text-muted-foreground">PNG, AI, PSD, CDR · maks. 25 MB · hanya PNG yang tampil di 3D</p>
      {progress !== null && (
        <div role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded bg-muted">
          <div className="h-full bg-primary transition-[width]" style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <p className="flex items-start gap-2 text-sm text-destructive" role="alert"><FileWarning className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
      {art && (
        <div className="panel flex items-center gap-3 p-3 text-sm">
          <Paperclip className="h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 flex-1"><p className="truncate">{art.fileName}</p>
            <p className="text-xs text-muted-foreground">{art.renderable ? 'Pratinjau aktif di model 3D' : 'Dilampirkan sebagai file asli. Pratinjau 3D tidak tersedia untuk format ini.'}</p></div>
          <button onClick={clear} aria-label="Hapus artwork" className="rounded p-1.5 hover:text-destructive"><Trash2 className="h-4 w-4" /></button>
        </div>
      )}
    </div>
  )
}
