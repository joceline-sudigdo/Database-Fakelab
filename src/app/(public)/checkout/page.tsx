import type { Metadata } from 'next'
import RequireRole from '@/components/layout/RequireRole'
import View from '@/views/customer/CheckoutPage'

export const metadata: Metadata = { title: 'Checkout' }

export default function Page() {
  return <RequireRole allow={['customer']}><View /></RequireRole>
}
