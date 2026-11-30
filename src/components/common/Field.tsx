'use client'
import type { ReactNode } from 'react'

export default function Field({ label, error, children }: { label: string; error?: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="label-tech">{label}</span>
      <div className="mt-1">{children}</div>
      {error && <span role="alert" className="mt-1 block text-xs text-destructive">{error}</span>}
    </label>
  )
}
