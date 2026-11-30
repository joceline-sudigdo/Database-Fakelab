'use client'
import type { ReactNode } from 'react'
import { AlertTriangle, PackageOpen } from 'lucide-react'

interface Props {
  loading: boolean; error: string | null; empty?: boolean; emptyText?: string
  onRetry?: () => void; children: ReactNode
}

export default function AsyncState({ loading, error, empty, emptyText = 'Belum ada data.', onRetry, children }: Props) {
  if (loading) return <div className="panel animate-pulse p-10 text-center text-sm text-muted-foreground" role="status">Memuat data…</div>
  if (error) return (
    <div className="panel flex flex-col items-center gap-3 border-destructive/40 p-10 text-center" role="alert">
      <AlertTriangle className="h-6 w-6 text-destructive" />
      <p className="text-sm text-destructive">{error}</p>
      {onRetry && <button className="btn btn-outline" onClick={onRetry}>Coba lagi</button>}
    </div>
  )
  if (empty) return (
    <div className="panel flex flex-col items-center gap-3 p-10 text-center">
      <PackageOpen className="h-6 w-6 text-muted-foreground" />
      <p className="text-sm text-muted-foreground">{emptyText}</p>
    </div>
  )
  return <>{children}</>
}
