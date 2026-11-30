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

  return (
    <>
      <PageHeader judul="Checkout" />
      <section className="mx-auto grid max-w-6xl gap-8 px-5 py-10 lg:grid-cols-[1.2fr_1fr]">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="panel space-y-4 p-5">
            <h2 className="text-xl font-bold">Alamat pengiriman</h2>
            <Field label="Nama penerima" error={errors.nama?.message}><input className={inputCls} {...register('nama')} /></Field>
            <Field label="Telepon" error={errors.telepon?.message}><input className={inputCls} inputMode="tel" {...register('telepon')} /></Field>
            <Field label="Alamat lengkap" error={errors.alamat?.message}><textarea rows={3} className={inputCls} {...register('alamat')} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Kota" error={errors.kota?.message}><input className={inputCls} {...register('kota')} /></Field>
              <Field label="Kode pos" error={errors.kodePos?.message}><input className={inputCls} inputMode="numeric" {...register('kodePos')} /></Field>
            </div>
            <Field label="Catatan tambahan" error={errors.catatan?.message}><textarea rows={2} className={inputCls} {...register('catatan')} /></Field>
          </div>
          <fieldset className="panel space-y-3 p-5">
            <legend className="px-1 text-xl font-bold">Opsi pesanan</legend>
            <label className={`block rounded border p-3 text-sm ${vendor ? 'opacity-50' : ''} ${mode === 'langsung_bayar' ? 'border-primary' : 'border-border'}`}>
              <input type="radio" value="langsung_bayar" disabled={vendor} className="mr-2" {...register('mode')} /><b>Langsung Bayar</b>
              <p className="ml-6 text-muted-foreground">Memakai harga estimasi sebagai harga awal. Pembayaran penuh, ongkir sudah termasuk.</p></label>
            <label className={`block rounded border p-3 text-sm ${mode === 'mau_nawar' ? 'border-primary' : 'border-border'}`}>
              <input type="radio" value="mau_nawar" className="mr-2" {...register('mode')} /><b>Mau Nawar</b>
              <p className="ml-6 text-muted-foreground">Pesanan berstatus menunggu. Negosiasi lewat WhatsApp, lalu admin menetapkan harga final.</p></label>
            {vendor && <p className="text-sm text-warning">Ada item Vendor Pabrik (100 pcs ke atas), sehingga pesanan harus melalui negosiasi.</p>}
          </fieldset>
          {blocked && <p role="alert" className="text-sm text-destructive">Ada item di bawah minimal order. Perbaiki di keranjang.</p>}
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
          <button className="btn btn-primary w-full" disabled={isSubmitting || blocked}>{isSubmitting ? 'Memproses…' : 'Buat pesanan'}</button>
        </form>

        <aside className="space-y-4">
          <h2 className="text-xl font-bold">Ringkasan</h2>
          <AsyncState loading={lk.loading} error={lk.error} onRetry={lk.reload} empty={!lk.data}>
            {lk.data && items.map((i) => <div key={i.id} className="panel p-4"><ItemSummary item={i} lk={lk.data!} /></div>)}
          </AsyncState>
          <div className="panel p-4"><p className="label-tech">Estimasi total (final ditetapkan sistem/admin)</p><p className="text-2xl font-bold">{formatRupiah(total)}</p></div>
        </aside>
      </section>
    </>
  )
}
