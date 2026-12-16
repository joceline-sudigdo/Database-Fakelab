'use client'
import { useEffect, useState } from 'react'
import { remaining } from '@/utils/payment'

/** Sisa waktu menuju jatuh tempo; diperbarui tiap 30 detik. */
export default function Countdown({ to, className = '' }: { to: string; className?: string }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t) }, [])
  const soon = new Date(to).getTime() - now < 3 * 3600000
  return <span className={`${soon ? 'text-destructive' : ''} ${className}`}>{remaining(to, now)}</span>
}
