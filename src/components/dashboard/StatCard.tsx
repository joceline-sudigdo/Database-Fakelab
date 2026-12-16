'use client'
import type { LucideIcon } from 'lucide-react'

type IconTone = 'red' | 'amber' | 'green' | 'blue' | 'gray'
const ICON_TONE: Record<IconTone, string> = {
  red: 'bg-primary/10 text-primary', amber: 'bg-warning/10 text-warning', green: 'bg-success/10 text-success',
  blue: 'bg-info/10 text-info', gray: 'bg-muted text-muted-foreground',
}

/**
 * Kartu ringkasan. highlight = kartu utama berlatar marun. Angka kecil (< 10) ditulis dua digit ("06") seperti referensi.
 * tone tetap didukung untuk mewarnai angka (mis. text-success untuk laba).
 */
export default function StatCard({ label, value, tone = '', highlight = false, icon: Icon, iconTone = 'gray', note, suffix }: {
  label: string; value: string | number; tone?: string; highlight?: boolean; icon?: LucideIcon; iconTone?: IconTone
  note?: string; suffix?: string
}) {
  const shown = typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < 10 ? String(value).padStart(2, '0') : value
  const zero = value === 0
  return (
    <div className={`flex flex-col justify-between gap-2 rounded-card p-5 ${highlight ? 'bg-brand text-white' : 'panel'}`}>
      <div className="flex items-start justify-between gap-3">
        <p className={`text-sm font-medium ${highlight ? 'text-white/90' : 'text-foreground/80'}`}>{label}</p>
        {Icon && (
          <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-field ${highlight ? 'bg-primary text-white' : ICON_TONE[iconTone]}`}>
            <Icon className="h-5 w-5" aria-hidden />
          </span>
        )}
      </div>
      <div className="flex items-end justify-between gap-2">
        <p className={`font-poster text-[2.6rem] leading-none ${highlight ? '' : zero ? 'text-muted-foreground/60' : tone}`}>
          {shown}{suffix && <span className="ml-1 text-xl text-muted-foreground">{suffix}</span>}
        </p>
        {note && <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs ${ICON_TONE[iconTone]}`}>{note}</span>}
      </div>
    </div>
  )
}

/** Gaya lama untuk dashboard customer (di luar panel admin). */
export function PlainStatCard({ label, value, tone = '' }: { label: string; value: string | number; tone?: string }) {
  return <div className="panel border-l-4 border-l-primary p-4"><p className="label-tech">{label}</p><p className={`mt-2 font-display text-3xl ${tone}`}>{value}</p></div>
}
