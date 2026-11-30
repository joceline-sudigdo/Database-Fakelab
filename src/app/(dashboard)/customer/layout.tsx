import type { ReactNode } from 'react'
import DashboardLayout from '@/components/layout/DashboardLayout'
import RequireRole from '@/components/layout/RequireRole'

export default function Layout({ children }: { children: ReactNode }) {
  return <RequireRole allow={['customer']}><DashboardLayout>{children}</DashboardLayout></RequireRole>
}
