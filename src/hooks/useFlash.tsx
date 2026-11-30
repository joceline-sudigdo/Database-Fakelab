'use client'
import { useState } from 'react'

export function useFlash() {
  const [m, setM] = useState<{ ok: boolean; text: string } | null>(null)
  const node = m ? <p role="status" className={`text-sm ${m.ok ? 'text-success' : 'text-destructive'}`}>{m.text}</p> : null
  return { flash: (ok: boolean, text: string) => setM({ ok, text }), node }
}
