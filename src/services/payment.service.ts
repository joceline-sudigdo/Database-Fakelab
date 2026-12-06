import { apiRequest } from './api'
import type { Order } from '@/types'

export const paymentService = {
  uploadProof: (kode: string, p: { fileName: string; mime: string; size: number; dataUrl?: string }) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/payment-proof`, {
      method: 'POST',
      body: JSON.stringify(p),
    }),
  verify: (kode: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/payment-verify`, {
      method: 'POST',
    }),
  reject: (kode: string, alasan: string) =>
    apiRequest<Order>(`/orders/${encodeURIComponent(kode)}/payment-reject`, {
      method: 'POST',
      body: JSON.stringify({ alasan }),
    }),
}
