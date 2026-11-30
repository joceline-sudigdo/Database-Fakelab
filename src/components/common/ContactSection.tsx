'use client'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Send } from 'lucide-react'
import { waLink } from '@/utils/format'
import { inputCls } from '@/utils/labels'

const schema = z.object({
  nama: z.string().min(2, 'Nama minimal 2 karakter'),
  telepon: z.string().regex(/^(\+62|62|0)8\d{7,12}$/, 'Nomor WhatsApp tidak valid, contoh 081234567890'),
  pesan: z.string().min(10, 'Pesan minimal 10 karakter'),
})
type Form = z.infer<typeof schema>

export default function ContactSection() {
  const [sent, setSent] = useState(false)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) })

  const onSubmit = (v: Form) => {
    window.open(waLink(`Halo FAKELAB, saya ${v.nama} (${v.telepon}).\n${v.pesan}`), '_blank', 'noopener')
    setSent(true); reset()
  }
  const field = inputCls
  const err = (m?: string) => m && <p className="mt-1 text-xs text-destructive" role="alert">{m}</p>

  return (
    <section id="kontak" className="mx-auto grid max-w-7xl gap-10 px-5 py-16 md:grid-cols-2">
      <div>
        <h2 className="text-3xl font-bold">Hubungi Kami</h2>
        <p className="mt-3 max-w-md text-muted-foreground">Ceritakan kebutuhan produksi Anda. Pesan akan dibuka di WhatsApp agar kami bisa membalas langsung.</p>
        <p className="mt-6 font-mono text-sm text-muted-foreground">Senin–Sabtu, 09.00–17.00 WIB</p>
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="panel space-y-4 p-5" noValidate>
        <div><label className="label-tech" htmlFor="nama">Nama</label><input id="nama" className={field} {...register('nama')} />{err(errors.nama?.message)}</div>
        <div><label className="label-tech" htmlFor="telepon">Nomor WhatsApp</label><input id="telepon" inputMode="tel" className={field} {...register('telepon')} />{err(errors.telepon?.message)}</div>
        <div><label className="label-tech" htmlFor="pesan">Pesan</label><textarea id="pesan" rows={4} className={field} {...register('pesan')} />{err(errors.pesan?.message)}</div>
        <button className="btn btn-primary w-full" disabled={isSubmitting}><Send className="h-4 w-4" /> Kirim via WhatsApp</button>
        {sent && <p className="flex items-center gap-2 text-sm text-success" role="status"><CheckCircle2 className="h-4 w-4" /> WhatsApp dibuka. Lanjutkan pengiriman di sana.</p>}
      </form>
    </section>
  )
}
