'use client'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import AsyncState from '@/components/common/AsyncState'
import Field from '@/components/common/Field'
import { useAsync } from '@/hooks/useAsync'
import { useFlash } from '@/hooks/useFlash'
import { authService } from '@/services/auth.service'
import { inputCls } from '@/utils/labels'
import PageTitle, { CardTitle } from '@/components/dashboard/PageTitle'

const schema = z.object({ nama: z.string().min(2, 'Nama minimal 2 karakter'), email: z.string().email('Email tidak valid'), password: z.string().min(8, 'Minimal 8 karakter') })
type F = z.infer<typeof schema>

export default function OwnerAdmins() {
  const { data, loading, error, reload } = useAsync(() => authService.listAdmins(), [])
  const { flash, node } = useFlash()
  const [busyId, setBusyId] = useState<string | null>(null)
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<F>({ resolver: zodResolver(schema) })

  const onSubmit = async (v: F) => {
    try { await authService.createAdmin(v.nama, v.email, v.password); flash(true, 'Akun admin dibuat.'); reset(); reload() }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') }
  }
  const toggle = async (id: string, aktif: boolean) => {
    setBusyId(id)
    try { await authService.setActive(id, aktif); reload() } catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal.') } finally { setBusyId(null) }
  }
  return (
    <div className="space-y-6">
      <PageTitle eyebrow="Khusus owner" title="Akun Admin" sub="Tambah admin baru dan atur siapa yang bisa masuk ke panel toko." />
      <form onSubmit={handleSubmit(onSubmit)} className="panel grid gap-4 p-5 sm:grid-cols-4" noValidate>
        <Field label="Nama" error={errors.nama?.message}><input className={inputCls} {...register('nama')} /></Field>
        <Field label="Email" error={errors.email?.message}><input type="email" className={inputCls} {...register('email')} /></Field>
        <Field label="Kata sandi awal" error={errors.password?.message}><input type="password" className={inputCls} autoComplete="new-password" {...register('password')} /></Field>
        <div className="flex items-start pt-5"><button className="btn btn-primary w-full" disabled={isSubmitting}>Tambah admin</button></div>
        <div className="sm:col-span-4">{node}</div>
      </form>
      <section className="panel">
      <CardTitle count={data?.length ?? 0}>Daftar admin</CardTitle>
      <AsyncState loading={loading} error={error} onRetry={reload} empty={!data?.length} emptyText="Belum ada akun admin.">
        <ul className="divide-y divide-border border-t border-border">{data?.map((u) => (
          <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm">
            <span className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field bg-brand font-code text-xs font-bold text-white">
                {u.nama.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()}</span>
              <span><span className="block font-semibold">{u.nama}</span><span className="text-muted-foreground">{u.email}</span></span>
            </span>
            <span className="flex items-center gap-3"><span className="badge inline-flex items-center gap-1.5 whitespace-nowrap" data-status={u.aktif ? 'diterima' : 'ditolak'}>{u.aktif ? 'Aktif' : 'Nonaktif'}</span>
              <button className="btn btn-outline h-8 px-3 normal-case tracking-normal" disabled={busyId === u.id} onClick={() => toggle(u.id, !u.aktif)}>{u.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button></span>
          </li>))}</ul>
      </AsyncState>
      </section>
    </div>
  )
}
