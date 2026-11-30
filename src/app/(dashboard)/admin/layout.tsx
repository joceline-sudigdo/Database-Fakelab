import type { ReactNode } from 'react'
import DashboardLayout from '@/components/layout/DashboardLayout'
import RequireRole from '@/components/layout/RequireRole'

/** Panel admin dipakai bersama role admin dan owner. Halaman khusus owner diberi guard tambahan. */
export default function Layout({ children }: { children: ReactNode }) {
  return <RequireRole allow={['admin', 'owner']}><DashboardLayout>{children}</DashboardLayout></RequireRole>
}
