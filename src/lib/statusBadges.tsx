import { Badge } from '@/components/ui/badge'
import type { AvailabilityStatus, PaymentStatus, ReservationStatus } from '@/types/database'

export function ReservationStatusBadge({ status }: { status: ReservationStatus }) {
  const map: Record<
    ReservationStatus,
    { label: string; variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary' | 'aqua' }
  > = {
    pending: { label: 'Pending', variant: 'warning' },
    awaiting_payment: { label: 'Awaiting Payment', variant: 'warning' },
    payment_verification: { label: 'Verifying Payment', variant: 'aqua' },
    confirmed: { label: 'Confirmed', variant: 'success' },
    checked_in: { label: 'Checked In', variant: 'default' },
    checked_out: { label: 'Checked Out', variant: 'secondary' },
    completed: { label: 'Completed', variant: 'success' },
    cancelled: { label: 'Cancelled', variant: 'destructive' },
    rejected: { label: 'Rejected', variant: 'destructive' },
  }
  const cfg = map[status] ?? { label: status, variant: 'secondary' as const }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const map: Record<
    PaymentStatus,
    { label: string; variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary' | 'aqua' }
  > = {
    unpaid: { label: 'Unpaid', variant: 'warning' },
    partially_paid: { label: 'Partially Paid', variant: 'aqua' },
    awaiting_verification: { label: 'Awaiting Verification', variant: 'aqua' },
    paid: { label: 'Paid', variant: 'success' },
    rejected: { label: 'Rejected', variant: 'destructive' },
    refunded: { label: 'Refunded', variant: 'secondary' },
  }
  const cfg = map[status] ?? { label: status, variant: 'secondary' as const }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}

export function AvailabilityBadge({ status }: { status: AvailabilityStatus }) {
  const map: Record<
    AvailabilityStatus,
    { label: string; variant: 'success' | 'default' | 'warning' | 'secondary' }
  > = {
    available: { label: 'Available', variant: 'success' },
    occupied: { label: 'Occupied', variant: 'default' },
    maintenance: { label: 'Maintenance', variant: 'warning' },
    archived: { label: 'Archived', variant: 'secondary' },
  }
  const cfg = map[status] ?? { label: status, variant: 'secondary' as const }
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>
}
