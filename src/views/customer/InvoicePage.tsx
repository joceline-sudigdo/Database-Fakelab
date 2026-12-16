'use client'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, Printer } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import { accountText } from '@/components/payment/PaymentHistory'
import { useAsync } from '@/hooks/useAsync'
import { useLookups } from '@/hooks/useLookups'
import { orderService } from '@/services/order.service'
import { paymentService } from '@/services/payment.service'
import { useAuthStore } from '@/stores/authStore'
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/utils/format'
import { categoryLabel } from '@/utils/labels'
import { amountDue, openStage, received, stageLabel } from '@/utils/payment'

/** Invoice (belum lunas) atau kwitansi (lunas) yang bisa dicetak / disimpan sebagai PDF lewat dialog cetak browser. */
export default function InvoicePage() {
  const { kode = '' } = useParams<{ kode: string }>() ?? {}
  const user = useAuthStore((s) => s.user)!
  const d = useAsync(async () => {
    const order = await orderService.get(kode)
    if (!order || (order.userId !== user.id && user.role === 'customer')) return undefined
    // Mode API: status, total, dan tagihan diambil dari database (orderDb) menimpa data pesanan.
    const { orderDb, ...pay } = await paymentService.forOrder(kode)
    return { order: { ...order, ...orderDb } as typeof order, ...pay }
  }, [kode])
  const lk = useLookups()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/customer/orders/${kode}`} className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-widest text-primary hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Detail pesanan</Link>
        <button className="btn btn-primary" onClick={() => window.print()}><Printer className="h-4 w-4" /> Cetak / simpan PDF</button>
      </div>
      <AsyncState loading={d.loading} error={d.error} onRetry={d.reload} empty={!d.data?.order.tagihan} emptyText="Invoice belum tersedia untuk pesanan ini.">
        {d.data?.order.tagihan && (() => {
          const { order, payments, accounts, refunds } = d.data
          const inv = order.tagihan!
          const ok = payments.filter((p) => p.status === 'diterima')
          const paid = received(payments); const lunas = !!order.lunasPada
          const stage = openStage(order)
          return (
            <article className="mx-auto max-w-3xl border-2 border-border bg-white p-8 text-sm text-neutral-900 print:border-0 print:p-0">
              <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-neutral-900 pb-4">
                <div><p className="font-display text-4xl">FAKELAB</p><p className="text-xs text-neutral-500">Sablon & apparel custom · Gresik</p></div>
                <div className="text-right">
                  <p className="font-mono text-xs font-bold uppercase tracking-widest">{lunas ? 'Kwitansi pembayaran' : 'Invoice'}</p>
                  <p className="font-mono text-lg font-bold">{inv.no}</p>
                  <p className="text-xs">Pesanan {order.kode}</p>
                </div>
              </header>
              <section className="grid gap-4 py-4 sm:grid-cols-2">
                <div><p className="text-xs font-bold uppercase text-neutral-500">Ditagihkan kepada</p>
                  <p>{order.alamat.nama}</p><p>{order.alamat.alamat}</p><p>{order.alamat.kota} {order.alamat.kodePos}</p><p>{order.alamat.telepon}</p></div>
                <div className="sm:text-right"><p><span className="text-neutral-500">Tanggal pesanan:</span> {formatTanggal(order.tanggal)}</p>
                  <p><span className="text-neutral-500">Termin:</span> {inv.termin === 'dp' ? 'DP + pelunasan' : 'Bayar penuh'}</p>
                  {stage && <p><span className="text-neutral-500">Jatuh tempo:</span> {formatTanggalJam(inv.jatuhTempo)}</p>}</div>
              </section>
              <table className="w-full text-left">
                <thead className="border-y border-neutral-900 text-xs uppercase"><tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Estimasi</th></tr></thead>
                <tbody>{order.items.map((i) => {
                  const p = lk.data?.products.find((x) => x.id === i.config.productId)
                  return <tr key={i.id} className="border-b border-neutral-200"><td className="py-2">{p ? `${p.nama} (${categoryLabel[p.kategori]})` : i.config.productId}</td>
                    <td className="py-2 text-right">{i.estimate.quantity} pcs</td><td className="py-2 text-right">{formatRupiah(i.estimate.estimatedTotal)}</td></tr>
                })}</tbody>
              </table>
              <dl className="ml-auto mt-4 max-w-xs space-y-1 [&>div]:gap-3 [&_dd]:shrink-0 [&_dd]:whitespace-nowrap [&_dd]:text-right">
                <div className="flex justify-between"><dt>Harga final (termasuk ongkir)</dt><dd className="font-bold">{formatRupiah(order.hargaFinal ?? 0)}</dd></div>
                {ok.map((p) => <div key={p.id} className="flex justify-between text-neutral-600"><dt>{stageLabel[p.tahap]} {formatTanggal(p.diprosesPada!)}</dt><dd>− {formatRupiah(p.nominalDiterima ?? p.nominal)}</dd></div>)}
                {ok.some((p) => (p.nominalDiterima ?? p.nominal) < (order.hargaFinal ?? 0)) && <div className="flex justify-between text-xs text-neutral-500"><dt>Kode unik ditanggung FAKELAB</dt><dd /></div>}
                {refunds.map((r) => <div key={r.id} className="flex justify-between text-neutral-600"><dt>Refund {formatTanggal(r.waktu)}</dt><dd>{formatRupiah(r.jumlah)}</dd></div>)}
                <div className="flex justify-between border-t border-neutral-900 pt-1 text-base font-bold">
                  <dt>{lunas ? 'Status' : stage ? `Bayar sekarang (${stageLabel[stage]})` : 'Total diterima'}</dt>
                  <dd>{lunas ? 'LUNAS' : stage ? formatRupiah(amountDue(inv)) : formatRupiah(paid)}</dd></div>
              </dl>
              {stage && (
                <section className="mt-6 border border-neutral-300 p-3 text-xs">
                  <p className="font-bold">Cara bayar</p>
                  <p>Transfer persis {formatRupiah(amountDue(inv))} ke salah satu kanal berikut, lalu unggah bukti di halaman pesanan:</p>
                  <ul className="mt-1 list-disc pl-5">{accounts.filter((a) => a.aktif).map((a) => <li key={a.id}>{accountText(a)} · {a.nomor} · a.n. {a.atasNama}</li>)}</ul>
                </section>
              )}
              {lunas && <p className="mt-6 inline-block -rotate-3 border-4 border-green-700 px-4 py-1 font-mono text-xl font-bold text-green-700">LUNAS · {formatTanggal(order.lunasPada!)}</p>}
              <p className="mt-8 text-[10px] text-neutral-500">Dokumen ini dibuat otomatis oleh sistem FAKELAB dan sah tanpa tanda tangan. Data rekening adalah contoh.</p>
            </article>
          )
        })()}
      </AsyncState>
    </div>
  )
}
