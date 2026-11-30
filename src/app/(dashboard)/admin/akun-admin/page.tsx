import type { Metadata } from 'next'
import RequireRole from '@/components/layout/RequireRole'
import View from '@/views/owner/OwnerAdmins'

export const metadata: Metadata = { title: 'Akun Admin' }

export default function Page() {
  return <RequireRole allow={['owner']}><View /></RequireRole>
}
