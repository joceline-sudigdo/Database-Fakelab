'use client'
import { jktDate, todayJkt } from '@/utils/format'
import { inputCls } from '@/utils/labels'

export interface Range { from: string; to: string }
export const allTime: Range = { from: '', to: '' }

export default function DateRange({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  const t = todayJkt()
  const ago = (d: number) => jktDate(new Date(Date.now() - d * 86400000))
  const bad = !!value.from && !!value.to && value.from > value.to
  return (
    <div className="flex flex-wrap items-end gap-3">
      <label className="text-sm"><span className="label-tech block">Dari</span><input type="date" className={inputCls} value={value.from} max={value.to || undefined} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
      <label className="text-sm"><span className="label-tech block">Sampai</span><input type="date" className={inputCls} value={value.to} min={value.from || undefined} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
      <button className="btn btn-outline" onClick={() => onChange({ from: t.slice(0, 8) + '01', to: t })}>Bulan ini</button>
      <button className="btn btn-outline" onClick={() => onChange({ from: ago(30), to: t })}>30 hari</button>
      <button className="btn btn-outline" onClick={() => onChange(allTime)}>Semua</button>
      {bad && <p role="alert" className="w-full text-sm text-destructive">Tanggal awal harus sebelum tanggal akhir.</p>}
    </div>
  )
}
