import { Printer } from 'lucide-react'
import type { Reservation, ResortSettings } from '@/types/database'
import { formatCurrency, formatDate } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { PaymentStatusBadge, ReservationStatusBadge } from '@/lib/statusBadges'

interface PrintableReceiptDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  reservation: Reservation | null
  settings: ResortSettings | null
}

export function PrintableReceiptDialog({
  open,
  onOpenChange,
  reservation,
  settings,
}: PrintableReceiptDialogProps) {
  if (!reservation) return null

  const balance = Math.max(reservation.total_amount - reservation.amount_paid, 0)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>Reservation Summary &amp; Receipt</DialogTitle>
        </DialogHeader>

        <div id="printable-receipt" className="space-y-4 rounded-2xl border border-border/60 bg-white/80 p-5 text-sm dark:bg-slate-900/70">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border/60 pb-3">
            <div>
              <p className="text-base font-bold">
                {settings?.resort_name ?? 'Azure Cove Resort & Sanctuary'}
              </p>
              <p className="text-xs text-muted-foreground">
                {settings?.address ?? 'El Nido, Palawan'} • {settings?.contact_phone ?? ''}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm font-bold">{reservation.reservation_code}</p>
              <p className="text-xs text-muted-foreground">
                Issued {formatDate(reservation.created_at)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <p className="text-muted-foreground">Check-In</p>
              <p className="font-semibold">{formatDate(reservation.check_in_date)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Check-Out</p>
              <p className="font-semibold">{formatDate(reservation.check_out_date)}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Guests</p>
              <p className="font-semibold">{reservation.guest_count}</p>
            </div>
            <div className="flex items-center gap-2">
              <ReservationStatusBadge status={reservation.status} />
              <PaymentStatusBadge status={reservation.payment_status} />
            </div>
          </div>

          <div className="space-y-2 border-t border-border/60 pt-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Reserved Items
            </p>
            {(reservation.reservation_items ?? []).map((item) => (
              <div key={item.id} className="flex justify-between text-xs">
                <span>
                  {item.item_name} ({item.quantity} × {item.nights_or_units})
                </span>
                <span className="font-medium">{formatCurrency(item.total_price)}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1 border-t border-border/60 pt-3 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Subtotal</span>
              <span>{formatCurrency(reservation.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Tax</span>
              <span>{formatCurrency(reservation.tax_amount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold">
              <span>Total Amount</span>
              <span>{formatCurrency(reservation.total_amount)}</span>
            </div>
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Amount Paid</span>
              <span>{formatCurrency(reservation.amount_paid)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>Remaining Balance</span>
              <span>{formatCurrency(balance)}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button type="button" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print Receipt
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
