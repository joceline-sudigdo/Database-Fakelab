import type { Metadata } from 'next'
import RequireRole from '@/components/layout/RequireRole'
import { OwnerReports } from '@/views/owner/OwnerReports'

export const metadata: Metadata = { title: 'Laporan Penjualan' }

export default function Page() {
  return <RequireRole allow={['owner']}><OwnerReports /></RequireRole>
}
