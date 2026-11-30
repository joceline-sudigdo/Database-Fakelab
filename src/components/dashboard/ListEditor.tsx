'use client'
import { Plus, Trash2 } from 'lucide-react'
import { inputCls } from '@/utils/labels'

export interface Col<T> { key: keyof T & string; label: string; type: 'text' | 'number'; nullable?: boolean; readOnly?: boolean }

/** Editor baris generik. Nilai number kosong menjadi null jika `nullable`. */
export default function ListEditor<T extends object>({ rows, cols, onChange, makeNew, canRemove = true }: {
  rows: T[]; cols: Col<T>[]; onChange: (r: T[]) => void; makeNew?: () => T; canRemove?: boolean
}) {
  const set = (i: number, k: keyof T & string, raw: string, c: Col<T>) => {
    const v = c.type === 'number' ? (raw === '' ? (c.nullable ? null : 0) : Number(raw)) : raw
    onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)))
  }
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[28rem] text-sm">
          <thead className="label-tech text-left"><tr>{cols.map((c) => <th key={c.key} className="p-1">{c.label}</th>)}<th /></tr></thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {cols.map((c) => (
                  <td key={c.key} className="p-1">
                    <input className={inputCls} type={c.type === 'number' ? 'number' : 'text'} min={c.type === 'number' ? 0 : undefined} readOnly={c.readOnly} aria-label={c.label}
                      value={(r[c.key] as unknown as string | number | null) ?? ''} onChange={(e) => set(i, c.key, e.target.value, c)} />
                  </td>
                ))}
                <td className="p-1">{canRemove && <button aria-label="Hapus baris" className="rounded p-2 hover:text-destructive" onClick={() => onChange(rows.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {makeNew && <button className="btn btn-outline" onClick={() => onChange([...rows, makeNew()])}><Plus className="h-4 w-4" /> Tambah</button>}
    </div>
  )
}
