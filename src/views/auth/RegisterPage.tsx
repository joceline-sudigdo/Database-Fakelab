'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff } from 'lucide-react'
import Field from '@/components/common/Field'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/stores/authStore'
import { inputCls } from '@/utils/labels'

const schema = z.object({
  nama: z.string().min(2, 'Nama minimal 2 karakter'), email: z.string().email('Email tidak valid'),
  password: z.string().min(8, 'Minimal 8 karakter'), konfirmasi: z.string(),
}).refine((d) => d.password === d.konfirmasi, { path: ['konfirmasi'], message: 'Kata sandi tidak sama' })
type F = z.infer<typeof schema>

export default function RegisterPage() {
  const router = useRouter()
  const setUser = useAuthStore((s) => s.setUser)
  const [show, setShow] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: F) => {
    setErr(null)
    try { const u = await authService.register(v.nama, v.email, v.password); setUser(u); setOk(true); setTimeout(() => router.replace('/customer/dashboard'), 500) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Gagal mendaftar.') }
  }
  return (
    <section className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-bold">Daftar</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="panel mt-6 space-y-4 p-5" noValidate>
        <Field label="Nama lengkap" error={errors.nama?.message}><input className={inputCls} autoComplete="name" {...register('nama')} /></Field>
        <Field label="Email" error={errors.email?.message}><input type="email" className={inputCls} autoComplete="email" {...register('email')} /></Field>
        <Field label="Kata sandi" error={errors.password?.message}>
          <div className="relative"><input type={show ? 'text' : 'password'} className={inputCls} autoComplete="new-password" {...register('password')} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} className="absolute right-2 top-2 text-muted-foreground">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
        </Field>
        <Field label="Ulangi kata sandi" error={errors.konfirmasi?.message}><input type={show ? 'text' : 'password'} className={inputCls} autoComplete="new-password" {...register('konfirmasi')} /></Field>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        {ok && <p role="status" className="text-sm text-success">Akun dibuat. Mengalihkan…</p>}
        <button className="btn btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? 'Memproses…' : 'Daftar'}</button>
        <p className="text-sm text-muted-foreground">Sudah punya akun? <Link href="/login" className="text-primary underline">Masuk</Link></p>
      </form>
    </section>
  )
}
