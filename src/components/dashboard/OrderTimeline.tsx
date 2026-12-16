'use client'
import { formatTanggalJam } from '@/utils/format'
import { statusLabel } from '@/utils/labels'
import type { OrderMode, OrderStatus, StatusEntry } from '@/types'

/** Penjelasan singkat tiap tahap untuk pelanggan. */
export const statusInfo: Record<OrderStatus, string> = {
  pending: 'Spesifikasi & desain sedang ditinjau admin. Harga final ditetapkan setelah negosiasi.',
  perlu_klarifikasi: 'Admin butuh data tambahan sebelum pesanan bisa dilanjutkan.',
  menunggu_pembayaran: 'Tagihan sudah terbit. Transfer sesuai nominal (termasuk kode unik) sebelum jatuh tempo, lalu unggah bukti.',
  menunggu_verifikasi: 'Bukti pembayaran diterima dan sedang dicek admin.',
  diproses: 'Pembayaran (atau DP) terverifikasi. Screen diafdruk, tinta diracik, lalu dicetak dan di-curing.',
  dikirim: 'Pesanan lolos QC, dikemas, dan dikirim atau siap diambil di workshop.',
  selesai: 'Pesanan sudah diterima. Terima kasih sudah mencetak di FAKELAB!',
  dibatalkan: 'Pesanan ini dibatalkan.',
}

/** Urutan tahap normal. Mode "Mau Nawar" diawali Menunggu Konfirmasi. */
export const stagesFor = (mode: OrderMode): OrderStatus[] =>
  [...(mode === 'mau_nawar' ? ['pending' as const] : []), 'menunggu_pembayaran', 'menunggu_verifikasi', 'diproses', 'dikirim', 'selesai']

/** Log tahapan bernomor: tahap yang sudah lewat, tahap berjalan (merah), dan tahap berikutnya (redup). */
export default function OrderTimeline({ riwayat, mode, status }: { riwayat: StatusEntry[]; mode?: OrderMode; status?: OrderStatus }) {
  const done = new Set(riwayat.map((r) => r.status))
  const upcoming = mode && status && status !== 'dibatalkan' ? stagesFor(mode).filter((s) => !done.has(s)) : []
  const rows = [...riwayat.map((r) => ({ ...r, future: false })), ...upcoming.map((s) => ({ status: s, waktu: '', catatan: undefined, future: true }))]

  return (
    <ol className="space-y-2">
      {rows.map((r, i) => {
        const current = !r.future && i === riwayat.length - 1
        const red = current && (r.status === 'perlu_klarifikasi' || r.status === 'dibatalkan')
        return (
          <li key={i} className={`relative border-l-4 p-3 ${current ? `${red ? 'border-destructive' : 'border-primary'} bg-primary/10` : r.future ? 'border-border opacity-60' : 'border-border'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className={`font-mono text-xs font-bold uppercase tracking-widest ${current ? 'text-primary' : ''}`}>
                <span className="mr-2 inline-grid h-5 w-5 place-items-center border border-current text-[10px]">{i + 1}</span>{statusLabel[r.status]}
              </p>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">{r.future ? 'Dijadwalkan' : formatTanggalJam(r.waktu)}</p>
            </div>
            {(r.catatan || current || r.future) && <p className="mt-1 text-sm text-muted-foreground">{r.catatan ?? statusInfo[r.status]}</p>}
            <p className="mt-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
              Status: [ {current ? <span className="text-primary">Sedang berjalan</span> : r.future ? 'Antrean' : 'Selesai ✓'} ]
            </p>
          </li>
        )
      })}
    </ol>
  )
}
