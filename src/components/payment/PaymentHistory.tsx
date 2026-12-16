'use client'
import { Badge } from '@/components/ui/badge'
import { formatRupiah, formatTanggalJam } from '@/utils/format'
import { methodLabel, paymentStatusLabel, stageLabel } from '@/utils/payment'
import type { Payment, PaymentAccount, PaymentStatus } from '@/types'

export const payVariant: Record<PaymentStatus, 'warning' | 'success' | 'destructive'> = { menunggu: 'warning', diterima: 'success', ditolak: 'destructive' }

export function PaymentBadge({ s }: { s: PaymentStatus }) {
  return <Badge variant={payVariant[s]} data-status={s}>{paymentStatusLabel[s]}</Badge>
}

export const accountText = (a?: PaymentAccount) => (a ? `${methodLabel[a.metode]} · ${a.nama}` : 'Kanal dihapus')

/** Riwayat semua percobaan pembayaran sebuah pesanan (bukti ditolak tetap tercatat). */
export default function PaymentHistory({ payments, accounts }: { payments: Payment[]; accounts: PaymentAccount[] }) {
  if (!payments.length) return <p className="text-sm text-muted-foreground">Belum ada pembayaran.</p>
  return (
    <ol className="space-y-2">
      {payments.map((p) => (
        <li key={p.id} className="border border-border p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-xs font-bold uppercase tracking-widest">{stageLabel[p.tahap]} · {p.noInvoice}</p>
            <PaymentBadge s={p.status} />
          </div>
          <p className="mt-1 font-display text-2xl">{formatRupiah(p.nominalDiterima ?? p.nominal)}</p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {accountText(accounts.find((a) => a.id === p.accountId))} · dikirim {formatTanggalJam(p.dibuat)} · {p.bukti.fileName}
          </p>
          {p.nominalDiterima !== undefined && p.nominalDiterima !== p.nominal && (
            <p className="mt-1 text-xs text-warning">Tagihan {formatRupiah(p.nominal)}, yang masuk {formatRupiah(p.nominalDiterima)}.</p>
          )}
          {p.status === 'ditolak' && p.alasan && <p className="mt-1 text-xs text-destructive">Alasan: {p.alasan}</p>}
          {p.diprosesPada && <p className="mt-1 font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Diproses {formatTanggalJam(p.diprosesPada)}{p.diprosesOleh ? ` oleh ${p.diprosesOleh}` : ''}</p>}
        </li>
      ))}
    </ol>
  )
}
