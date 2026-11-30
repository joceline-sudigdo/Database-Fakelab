'use client'
import { useState } from 'react'
import Field from '@/components/common/Field'
import { useFlash } from '@/hooks/useFlash'
import { authService } from '@/services/auth.service'
import { useAuthStore } from '@/stores/authStore'
import { inputCls } from '@/utils/labels'

export default function ProfilePage() {
  const { user, setUser } = useAuthStore()
  const [nama, setNama] = useState(user?.nama ?? '')
  const [busy, setBusy] = useState(false)
  const { flash, node } = useFlash()
  if (!user) return null
  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (nama.trim().length < 2) return flash(false, 'Nama minimal 2 karakter.')
    setBusy(true)
    try { setUser(await authService.updateProfile(user.id, nama.trim())); flash(true, 'Profil disimpan.') }
    catch (x) { flash(false, x instanceof Error ? x.message : 'Gagal menyimpan.') } finally { setBusy(false) }
  }
  return (
    <div className="max-w-md space-y-6">
      <h1 className="text-3xl font-bold">Profil</h1>
      <form onSubmit={save} className="panel space-y-4 p-5">
        <Field label="Nama"><input className={inputCls} value={nama} onChange={(e) => setNama(e.target.value)} /></Field>
        <Field label="Email"><input className={inputCls} value={user.email} disabled /></Field>
        {node}
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Menyimpan…' : 'Simpan'}</button>
      </form>
    </div>
  )
}
