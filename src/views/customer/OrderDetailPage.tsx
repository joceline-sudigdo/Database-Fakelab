'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft, MessageCircle, Upload } from 'lucide-react'
import AsyncState from '@/components/common/AsyncState'
import ItemSummary from '@/components/dashboard/ItemSummary'
import OrderTimeline from '@/components/dashboard/OrderTimeline'
import OrderStatusHero from '@/components/dashboard/OrderStatusHero'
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

  const bayarLabel = (o: NonNullable<typeof order>) =>
    o.diverifikasiPada ? 'Lunas · terverifikasi ✓' : o.bukti?.status === 'menunggu' ? 'Bukti dicek admin' : o.bukti?.status === 'ditolak' ? 'Bukti ditolak' : o.hargaFinal === null ? 'Menunggu harga final' : 'Belum dibayar'

  return (
    <div className="space-y-6">
      <Link href="/customer/orders" className="inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-widest text-primary hover:underline"><ArrowLeft className="h-3.5 w-3.5" /> Pesanan saya</Link>
      <AsyncState loading={o.loading} error={o.error} onRetry={o.reload} empty={!order} emptyText="Pesanan tidak ditemukan.">
        {order && (<>
          <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-border pb-5">
            <div>
              <p className="flex flex-wrap items-center gap-3"><span className="stamp text-[10px]">● Lacak pesanan</span><span className="label-tech">// Monitor progres produksi</span></p>
              <h1 className="mt-4 text-5xl md:text-6xl">Status <span className="accent-word">pesanan</span></h1>
            </div>
            <div className="text-right">
              <p className="label-tech">Kode pesanan aktif</p>
              <p className="mt-1 border-2 border-border bg-card px-3 py-2 font-mono text-sm font-bold"># {order.kode}</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
            <div className="space-y-6">
              <OrderStatusHero order={order} />
              {order.status === 'perlu_klarifikasi' && (
                <section className="border-2 border-destructive bg-destructive/10 p-5 text-sm" role="alert">
                  <h2 className="text-2xl text-destructive">Admin butuh klarifikasi</h2>
                  <p className="mt-1">{order.catatanNego || 'Ada data pesanan yang perlu dilengkapi.'}</p>
                  <a className="btn btn-primary mt-4" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin melengkapi klarifikasi untuk pesanan ${order.kode}.`)}>
                    <MessageCircle className="h-4 w-4" /> Balas via WhatsApp</a>
                </section>
              )}
              <section className="panel p-5">
                <div className="mb-4 flex items-center justify-between border-b-2 border-border pb-3">
                  <h2 className="text-2xl">Log tahapan pesanan</h2><span className="label-tech">[ {order.riwayat.length} entri ]</span>
                </div>
                <OrderTimeline riwayat={order.riwayat} mode={order.mode} status={order.status} />
              </section>
            </div>

            <div className="space-y-6">
              {/* Kartu perintah kerja */}
              <section className="border-2 border-primary bg-card shadow-hard">
                <div className="flex items-start justify-between gap-3 bg-primary p-4 text-primary-foreground">
                  <div><p className="font-mono text-[10px] font-bold uppercase tracking-widest opacity-90">Kartu pesanan // tiket</p><p className="mt-1 font-display text-3xl">#{order.kode}</p></div>
                  {order.diverifikasiPada && <span className="rotate-3 border-2 border-foreground bg-background px-2 py-1 font-mono text-[10px] font-bold uppercase text-foreground">Lunas ✓</span>}
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 border-b border-border p-4 font-mono text-xs">
                  <div><dt className="label-tech">Penerima</dt><dd className="mt-0.5">{order.alamat.nama}</dd></div>
                  <div><dt className="label-tech">Tanggal masuk</dt><dd className="mt-0.5">{formatTanggalJam(order.tanggal)}</dd></div>
                  <div><dt className="label-tech">WhatsApp</dt><dd className="mt-0.5">{order.alamat.telepon}</dd></div>
                  <div><dt className="label-tech">Kirim ke</dt><dd className="mt-0.5">{order.alamat.kota} {order.alamat.kodePos}</dd></div>
                  <div className="col-span-2"><dt className="label-tech">Alamat</dt><dd className="mt-0.5">{order.alamat.alamat}</dd></div>
                  {order.catatan && <div className="col-span-2"><dt className="label-tech">Catatan</dt><dd className="mt-0.5">{order.catatan}</dd></div>}
                  {order.catatanNego && order.status !== 'perlu_klarifikasi' && <div className="col-span-2"><dt className="label-tech">Catatan admin</dt><dd className="mt-0.5">{order.catatanNego}</dd></div>}
                </dl>
                <div className="space-y-5 border-b border-border p-4">
                  <p className="label-tech flex justify-between"><span>Rincian spesifikasi produk</span><span className="text-primary">{order.items.length} item</span></p>
                  <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
                    {lk.data && order.items.map((i) => <ItemSummary key={i.id} item={i} lk={lk.data!} compact />)}
                  </AsyncState>
                </div>
                <div className="space-y-2 p-4">
                  <p className="flex justify-between font-mono text-xs"><span className="label-tech">Estimasi awal</span><span>{formatRupiah(order.estimasiTotal)}</span></p>
                  <div className="flex items-end justify-between gap-3 border border-border p-3">
                    <span className="label-tech">Harga final</span>
                    <span className="font-display text-3xl text-primary">{order.hargaFinal !== null ? formatRupiah(order.hargaFinal) : 'Belum ditetapkan'}</span>
                  </div>
                  <p className="flex items-center justify-between font-mono text-xs"><span className="label-tech">Status pembayaran</span>
                    <span className={`border px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest ${order.diverifikasiPada ? 'border-success text-success' : 'border-border'}`}>{bayarLabel(order)}</span></p>
                  {order.bukti && <p className="font-mono text-[11px] text-muted-foreground">Bukti: {order.bukti.fileName}{order.bukti.status === 'ditolak' ? ` — ditolak (${order.bukti.alasan})` : ''}</p>}
                  <p className="text-xs text-muted-foreground">Pembayaran penuh. Ongkir sudah termasuk dalam harga final.</p>
                </div>
              </section>

              {order.status === 'menunggu_pembayaran' && order.hargaFinal !== null && (
                <section className="panel space-y-3 p-5 text-sm">
                  <h2 className="text-2xl">Pembayaran</h2>
                  <p>Transfer <b className="text-primary">{formatRupiah(order.hargaFinal)}</b> ke <b>Bank Contoh 1234567890</b> a.n. FAKELAB <span className="text-muted-foreground">(data mock)</span>.</p>
                  <p className="border-l-4 border-secondary bg-secondary/10 p-2 text-xs text-muted-foreground">Pembayaran QRIS otomatis akan tersedia setelah backend terpasang. Untuk sementara, unggah bukti transfer.</p>
                  <label className="btn btn-primary w-full cursor-pointer">
                    <Upload className="h-4 w-4" /> {busy ? 'Mengunggah…' : 'Unggah bukti pembayaran'}
                    <input type="file" accept=".jpg,.jpeg,.png,.pdf" className="sr-only" disabled={busy}
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = '' }} /></label>
                  <p className="label-tech">JPG, PNG, PDF · maks. 5 MB</p>
                  {err && <p role="alert" className="text-destructive">{err}</p>}
                </section>
              )}

              <section className="panel space-y-3 p-5">
                <p className="label-tech">Aksi cepat</p>
                {order.mode === 'mau_nawar' && order.status === 'pending' ? (
                  <a className="btn btn-cream w-full" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin negosiasi pesanan ${order.kode} (estimasi ${formatRupiah(order.estimasiTotal)}).`)}>
                    <MessageCircle className="h-4 w-4" /> Nego harga via WhatsApp</a>
                ) : (
                  <a className="btn btn-cream w-full" target="_blank" rel="noreferrer" href={waLink(`Halo FAKELAB, saya ingin bertanya tentang pesanan ${order.kode}.`)}>
                    <MessageCircle className="h-4 w-4" /> Tanya tim produksi via WA</a>
                )}
                <Link href="/katalog" className="btn btn-outline w-full">Kembali ke katalog</Link>
              </section>
            </div>
          </div>
        </>)}
      </AsyncState>
    </div>
  )
}
