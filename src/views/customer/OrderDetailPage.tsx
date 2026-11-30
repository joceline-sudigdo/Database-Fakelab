'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { MessageCircle, Upload } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import StatusBadge from '@/components/common/StatusBadge'
import ItemSummary from '@/components/dashboard/ItemSummary'
import OrderTimeline from '@/components/dashboard/OrderTimeline'
import { useAsync } from '@/hooks/useAsync'
import { useLookups } from '@/hooks/useLookups'
import { orderService } from '@/services/order.service'
import { paymentService } from '@/services/payment.service'
import { useAuthStore } from '@/stores/authStore'
import { formatRupiah, formatTanggalJam, waLink } from '@/utils/format'

const OK = ['image/jpeg', 'image/png', 'application/pdf']

export default function OrderDetailPage() {
  const { kode = '' } = useParams<{ kode: string }>()
  const user = useAuthStore((s) => s.user)!
  const o = useAsync(() => orderService.get(kode), [kode])
  const lk = useLookups()
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const order = o.data && o.data.userId === user.id ? o.data : undefined

  const upload = (f: File) => {
    setErr(null)
    if (!OK.includes(f.type)) return setErr('Format harus JPG, PNG, atau PDF.')
    if (f.size > 5 * 1024 * 1024) return setErr('Ukuran maksimal 5 MB.')
    setBusy(true)
    const r = new FileReader()
    r.onerror = () => { setBusy(false); setErr('File gagal dibaca.') }
    r.onload = async () => {
      try {
        // Pratinjau hanya disimpan untuk gambar kecil (batas localStorage); file asli butuh backend.
        const dataUrl = f.type.startsWith('image/') && f.size < 600 * 1024 ? (r.result as string) : undefined
        await paymentService.uploadProof(kode, { fileName: f.name, mime: f.type, size: f.size, dataUrl })
        o.reload()
      } catch (x) { setErr(x instanceof Error ? x.message : 'Unggahan gagal.') } finally { setBusy(false) }
    }
    r.readAsDataURL(f)
  }

  return (
    <div className="space-y-6">
      <Link href="/customer/orders" className="text-sm text-primary">← Pesanan saya</Link>
      <AsyncState loading={o.loading} error={o.error} onRetry={o.reload} empty={!order} emptyText="Pesanan tidak ditemukan.">
        {order && (<>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-mono text-2xl font-bold">{order.kode}</h1><StatusBadge s={order.status} />
          </div>
          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-4">
              <section className="panel p-5 text-sm">
                <h2 className="mb-2 text-lg font-bold">Informasi</h2>
                <p>Tanggal: {formatTanggalJam(order.tanggal)}</p>
                <p>Opsi: {order.mode === 'mau_nawar' ? 'Mau Nawar' : 'Langsung Bayar'}</p>
                <p>Kirim ke: {order.alamat.nama}, {order.alamat.alamat}, {order.alamat.kota} {order.alamat.kodePos}</p>
                {order.catatan && <p>Catatan: {order.catatan}</p>}
                {order.catatanNego && order.status !== 'perlu_klarifikasi' && <p>Catatan admin: {order.catatanNego}</p>}
              </section>
              {order.status === 'perlu_klarifikasi' && (
                <section className="panel space-y-3 border-destructive/50 p-5 text-sm" role="alert">
                  <h2 className="text-lg font-bold text-destructive">Admin butuh klarifikasi</h2>
                  <p>{order.catatanNego || 'Ada data pesanan yang perlu dilengkapi.'}</p>
                  <a className="btn btn-primary" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin melengkapi klarifikasi untuk pesanan ${order.kode}.`)}>
                    <MessageCircle className="h-4 w-4" /> Balas via WhatsApp</a>
                </section>
              )}
              <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
                {lk.data && order.items.map((i) => <div key={i.id} className="panel p-5"><ItemSummary item={i} lk={lk.data!} /></div>)}
              </AsyncState>
              <section className="panel p-5 text-sm">
                <h2 className="mb-2 text-lg font-bold">Pembayaran</h2>
                <p>Estimasi awal: {formatRupiah(order.estimasiTotal)}</p>
                <p className="text-lg font-bold">{order.hargaFinal !== null ? `Harga final: ${formatRupiah(order.hargaFinal)}` : 'Harga final belum ditetapkan admin.'}</p>
                <p className="text-muted-foreground">Pembayaran penuh. Ongkir sudah termasuk dalam harga final.</p>
                {order.mode === 'mau_nawar' && order.status === 'pending' && (
                  <a className="btn btn-primary mt-3" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin negosiasi pesanan ${order.kode} (estimasi ${formatRupiah(order.estimasiTotal)}).`)}>
                    <MessageCircle className="h-4 w-4" /> Nego via WhatsApp</a>
                )}
                {order.bukti && (
                  <p className="mt-3">Bukti: <span className="font-mono">{order.bukti.fileName}</span> — {order.bukti.status === 'ditolak' ? `ditolak (${order.bukti.alasan})` : order.bukti.status}</p>
                )}
                {order.status === 'menunggu_pembayaran' && order.hargaFinal !== null && (
                  <div className="mt-4 space-y-3 rounded border border-primary/40 p-4">
                    <p>Transfer <b>{formatRupiah(order.hargaFinal)}</b> ke <b>Bank Contoh 1234567890</b> a.n. FAKELAB <span className="text-muted-foreground">(data mock)</span>.</p>
                    <p className="text-xs text-muted-foreground">Pembayaran QRIS otomatis akan tersedia setelah backend terpasang. Untuk sementara, unggah bukti transfer.</p>
                    <label className="btn btn-outline cursor-pointer">
                      <Upload className="h-4 w-4" /> {busy ? 'Mengunggah…' : 'Unggah bukti pembayaran'}
                      <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="sr-only" disabled={busy}
                        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} /></label>
                    <p className="font-mono text-xs text-muted-foreground">JPG, PNG, PDF · maks. 5 MB</p>
                    {err && <p role="alert" className="text-destructive">{err}</p>}
                  </div>
                )}
              </section>
            </div>
            <section className="panel h-fit p-5"><h2 className="mb-4 text-lg font-bold">Status pesanan</h2><OrderTimeline riwayat={order.riwayat} /></section>
          </div>
        </>)}
      </AsyncState>
    </div>
  )
}
