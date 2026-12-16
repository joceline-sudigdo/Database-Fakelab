import { Badge } from '@/components/ui/badge'
import { statusLabel } from '@/utils/labels'
import type { OrderStatus } from '@/types'

const variant: Record<OrderStatus, 'default' | 'secondary' | 'destructive' | 'outline' | 'warning' | 'success'> = {
  pending: 'warning', perlu_klarifikasi: 'destructive', menunggu_pembayaran: 'warning', menunggu_verifikasi: 'secondary',
  diproses: 'default', dikirim: 'default', selesai: 'success', dibatalkan: 'outline',
}

export default function StatusBadge({ s }: { s: OrderStatus }) {
  return <Badge variant={variant[s]} data-status={s}>{statusLabel[s]}</Badge>
}
