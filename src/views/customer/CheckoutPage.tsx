'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import PageHeader from '@/components/common/PageHeader'
import ItemSummary from '@/components/dashboard/ItemSummary'
import { useLookups } from '@/hooks/useLookups'
import { orderService } from '@/services/order.service'
import { useAuthStore } from '@/stores/authStore'
import { useCartStore } from '@/stores/cartStore'
import { formatRupiah } from '@/utils/format'
import { inputCls } from '@/utils/labels'

const schema = z.object({
  nama: z.string().min(2, 'Nama penerima wajib diisi'),
  telepon: z.string().regex(/^(\+62|62|0)8\d{7,12}$/, 'Nomor telepon tidak valid'),
  alamat: z.string().min(10, 'Alamat minimal 10 karakter'), kota: z.string().min(2, 'Kota wajib diisi'),
  kodePos: z.string().regex(/^\d{5}$/, 'Kode pos 5 digit'), catatan: z.string().max(500, 'Maksimal 500 karakter'),
  mode: z.enum(['langsung_bayar', 'mau_nawar']),
})
type F = z.infer<typeof schema>

export default function CheckoutPage() {
  const router = useRouter()
  const user = useAuthStore((s) => s.user)!
  const { items, clear } = useCartStore()
  const lk = useLookups()
  const [err, setErr] = useState<string | null>(null)
  const vendor = items.some((i) => i.estimate.vendorPabrik)
  const total = items.reduce((s, i) => s + i.estimate.estimatedTotal, 0)
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm<F>({
    resolver: zodResolver(schema), defaultValues: { nama: user.nama, mode: vendor ? 'mau_nawar' : 'langsung_bayar', catatan: '' },
  })
  const mode = vendor ? 'mau_nawar' : watch('mode')

  const onSubmit = async (v: F) => {
    setErr(null)
    try {
      const o = await orderService.create({ user, items, mode: vendor ? 'mau_nawar' : v.mode, catatan: v.catatan,
        alamat: { nama: v.nama, telepon: v.telepon, alamat: v.alamat, kota: v.kota, kodePos: v.kodePos } })
      clear(); router.replace(`/customer/orders/${o.kode}`)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Pesanan gagal dibuat.') }
  }

  if (!items.length) return (
    <section className="mx-auto max-w-xl px-5 py-20 text-center"><p className="text-muted-foreground">Keranjang kosong, tidak ada yang bisa di-checkout.</p>
      <Link href="/customizer" className="btn btn-primary mt-4">Mulai Custom</Link></section>
  )
  const blocked = items.some((i) => i.estimate.belowMinimum)

  const qty = items.reduce((s, i) => s + i.estimate.quantity, 0)
  const opsi = (on: boolean, off = false) => `block cursor-pointer border-2 p-3 text-sm transition-colors ${off ? 'cursor-not-allowed opacity-50' : ''} ${on ? 'border-primary bg-primary/10' : 'border-border hover:border-foreground'}`

  return (
    <>
      {/* Indikator tahap pemesanan */}
      <ol className="mx-auto mt-6 grid max-w-7xl gap-2 px-4 sm:grid-cols-3 sm:px-5" aria-label="Tahap pemesanan">
        {[['01', 'Pilih barang', '/katalog'], ['02', 'Desain & 3D', '/keranjang'], ['03', 'Rincian & checkout', '']].map(([n, t, h], i) => {
          const aktif = i === 2
          const body = <><span className={`px-1.5 py-0.5 ${aktif ? 'bg-primary-foreground text-primary' : 'bg-muted'}`}>{n}</span><span className="flex-1">{t}</span><span className={aktif ? 'tag bg-foreground text-background' : 'text-success'}>{aktif ? 'Aktif' : '✓ Selesai'}</span></>
          const cls = `flex items-center gap-3 border-2 px-3 py-2.5 font-mono text-[11px] font-bold uppercase tracking-widest ${aktif ? 'border-primary bg-primary text-primary-foreground shadow-hard' : 'border-border bg-card'}`
          return <li key={n}>{h ? <Link href={h} className={`${cls} hover:border-foreground`}>{body}</Link> : <div className={cls} aria-current="step">{body}</div>}</li>
        })}
      </ol>

      <PageHeader judul="Ringkasan & Checkout" tag={`Batch // ${items.length} item · ${qty} pcs`} deskripsi="// Review spesifikasi teknis & data pengiriman sebelum membuat pesanan.">
        <span className="stamp rotate-2">{mode === 'mau_nawar' ? 'Nego harga via WhatsApp' : 'Bayar penuh · ongkir termasuk'}</span>
      </PageHeader>

      <section className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-5 lg:grid-cols-[1.35fr_1fr]">
        {/* Kiri: spesifikasi tiap item + kalkulasi */}
        <div className="space-y-6">
          <div className="flex items-center justify-between border-b-2 border-border pb-2">
            <h2 className="text-2xl"><span className="text-primary">■</span> Spesifikasi teknis produksi</h2>
            <Link href="/keranjang" className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary hover:underline">[ Edit keranjang ]</Link>
          </div>
          <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
            {lk.data && items.map((i, n) => (
              <div key={i.id} className="panel p-5">
                <p className="label-tech mb-3 flex justify-between"><span>Item {String(n + 1).padStart(2, '0')}</span><span>Tech sheet v1</span></p>
                <ItemSummary item={i} lk={lk.data!} />
              </div>
            ))}
          </AsyncState>
          <div className="panel-red p-5">
            <p className="label-tech">Estimasi total keseluruhan</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
              <p className="font-display text-4xl text-primary sm:text-5xl md:text-6xl">{formatRupiah(total)}</p>
              <p className="label-tech text-right">{qty} pcs · rata-rata {formatRupiah(Math.round(total / Math.max(qty, 1)))}/pcs</p>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Harga final ditetapkan sistem/admin saat pesanan dikonfirmasi.</p>
          </div>
        </div>

        {/* Kanan: form data pengiriman */}
        <form onSubmit={handleSubmit(onSubmit)} className="panel h-fit space-y-4 p-5 lg:sticky lg:top-28" noValidate>
          <div className="flex items-start justify-between gap-3 border-b border-border pb-3">
            <div><h2 className="text-3xl">Data pengiriman</h2><p className="label-tech mt-1">// Alamat & opsi pesanan</p></div>
            <span className="tag">Step 03</span>
          </div>
          <Field label="Nama penerima *" error={errors.nama?.message}><input className={inputCls} {...register('nama')} /></Field>
          <Field label="Nomor WhatsApp *" error={errors.telepon?.message}><input className={inputCls} inputMode="tel" placeholder="08xxxxxxxxxx" {...register('telepon')} /></Field>
          <Field label="Alamat lengkap *" error={errors.alamat?.message}><textarea rows={3} className={inputCls} {...register('alamat')} /></Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kota *" error={errors.kota?.message}><input className={inputCls} {...register('kota')} /></Field>
            <Field label="Kode pos *" error={errors.kodePos?.message}><input className={inputCls} inputMode="numeric" {...register('kodePos')} /></Field>
          </div>
          <Field label="Catatan untuk tim produksi" error={errors.catatan?.message}><textarea rows={2} className={inputCls} placeholder="Contoh: warna tinta merah dicocokkan Pantone 186 C" {...register('catatan')} /></Field>

          <fieldset className="space-y-2">
            <legend className="label-tech mb-2">Opsi pesanan</legend>
            <label className={opsi(mode === 'langsung_bayar', vendor)}>
              <input type="radio" value="langsung_bayar" disabled={vendor} className="mr-2 accent-[hsl(var(--primary))]" {...register('mode')} /><b className="font-mono text-xs uppercase tracking-widest">Langsung bayar</b>
              <p className="ml-6 mt-1 text-muted-foreground">Harga estimasi jadi harga awal. Pembayaran penuh, ongkir sudah termasuk.</p></label>
            <label className={opsi(mode === 'mau_nawar')}>
              <input type="radio" value="mau_nawar" className="mr-2 accent-[hsl(var(--primary))]" {...register('mode')} /><b className="font-mono text-xs uppercase tracking-widest">Mau nawar</b>
              <p className="ml-6 mt-1 text-muted-foreground">Pesanan menunggu. Nego lewat WhatsApp, lalu admin menetapkan harga final.</p></label>
            {vendor && <p className="text-sm text-warning">Ada item Vendor Pabrik (100 pcs ke atas), jadi pesanan harus lewat negosiasi.</p>}
          </fieldset>

          {blocked && <p role="alert" className="text-sm text-destructive">Ada item di bawah minimal order. Perbaiki di keranjang.</p>}
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <button className="btn btn-primary h-14 w-full font-display text-xl tracking-wide" disabled={isSubmitting || blocked}>{isSubmitting ? 'Memproses…' : mode === 'mau_nawar' ? 'Kirim pengajuan nego →' : 'Buat pesanan →'}</button>
          <div className="border-2 border-secondary bg-secondary/10 p-3 text-sm">
            <p className="font-mono text-[11px] font-bold uppercase tracking-widest">ⓘ {mode === 'mau_nawar' ? 'Belum ada pembayaran di tahap ini' : 'Pembayaran setelah pesanan dibuat'}</p>
            <p className="mt-1 text-muted-foreground">{mode === 'mau_nawar'
              ? 'Admin akan meninjau spesifikasi dan menghubungimu via WhatsApp untuk menetapkan harga final.'
              : 'Setelah pesanan dibuat, tagihan dengan kode unik langsung terbit. Pilih bayar penuh atau DP, transfer sebelum jatuh tempo, lalu unggah bukti di halaman detail pesanan.'}</p>
          </div>
        </form>
      </section>
    </>
  )
}
