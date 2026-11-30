import type { Metadata } from 'next'
import RequireRole from '@/components/layout/RequireRole'
import { OwnerRecap } from '@/views/owner/OwnerReports'

export const metadata: Metadata = { title: 'Rekap Penjualan' }

export default function Page() {
  return <RequireRole allow={['owner']}><OwnerRecap /></RequireRole>
}
