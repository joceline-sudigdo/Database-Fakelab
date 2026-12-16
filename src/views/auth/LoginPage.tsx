'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff } from 'lucide-react'
import Field from '@/components/common/Field'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/stores/authStore'
import { inputCls } from '@/utils/labels'
import { homeFor } from '@/utils/nav'

const schema = z.object({ email: z.string().email('Email tidak valid'), password: z.string().min(6, 'Minimal 6 karakter') })
type F = z.infer<typeof schema>


export default function LoginPage() {
  const router = useRouter()
  const raw = useSearchParams()?.get('from') ?? null
  // Hanya terima path internal agar tidak bisa dipakai untuk redirect ke situs lain.
  const from = raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : null
  const setUser = useAuthStore((s) => s.setUser)
  const [show, setShow] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState(false)
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: F) => {
    setErr(null)
    try {
      const u = await authService.login(v.email, v.password)
      setUser(u); setOk(true)
      setTimeout(() => router.replace(from ?? homeFor[u.role]), 400)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Gagal masuk.') }
  }

  return (
    <section className="mx-auto max-w-md px-5 py-16">
      <h1 className="text-3xl font-bold">Masuk</h1>
      <form onSubmit={handleSubmit(onSubmit)} className="panel mt-6 space-y-4 p-5" noValidate>
        <Field label="Email" error={errors.email?.message}><input type="email" autoComplete="email" className={inputCls} {...register('email')} /></Field>
        <Field label="Kata sandi" error={errors.password?.message}>
          <div className="relative"><input type={show ? 'text' : 'password'} autoComplete="current-password" className={inputCls} {...register('password')} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} className="absolute right-2 top-2 text-muted-foreground">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>
        </Field>
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        {ok && <p role="status" className="text-sm text-success">Berhasil masuk. Mengalihkan…</p>}
        <button className="btn btn-primary w-full" disabled={isSubmitting}>{isSubmitting ? 'Memproses…' : 'Masuk'}</button>
        <p className="text-sm text-muted-foreground">Belum punya akun? <Link href="/register" className="text-primary underline">Daftar</Link></p>
      </form>
      <p className="mt-4 font-mono text-xs text-muted-foreground">Akun uji: customer@fakelab.test / customer123 · admin@fakelab.test / admin123 · owner@fakelab.test / owner123</p>
    </section>
  )
}
