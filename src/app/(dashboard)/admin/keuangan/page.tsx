import type { Metadata } from 'next'
import RequireRole from '@/components/layout/RequireRole'
import View from '@/views/owner/OwnerFinance'

export const metadata: Metadata = { title: 'Keuangan' }

export default function Page() {
  return <RequireRole allow={['owner']}><View /></RequireRole>
}
