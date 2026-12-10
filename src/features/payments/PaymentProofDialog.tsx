import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { CreditCard, Upload } from 'lucide-react'
import { submitPaymentProof, uploadPaymentReceiptFile } from '@/services/resortService'
import type { PaymentMethod, Reservation } from '@/types/database'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

interface PaymentProofDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  reservation: Reservation | null
  paymentMethods: PaymentMethod[]
  userId: string
  onSubmitted: () => void
}

export function PaymentProofDialog({
  open,
  onOpenChange,
  reservation,
  paymentMethods,
  userId,
  onSubmitted,
}: PaymentProofDialogProps) {
  const activeMethods = paymentMethods.filter((m) => m.is_active)
  const [methodId, setMethodId] = useState('')
  const [amount, setAmount] = useState('')
  const [referenceNumber, setReferenceNumber] = useState('')
  const [notes, setNotes] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open && reservation) {
      const remaining = Math.max(reservation.total_amount - reservation.amount_paid, 0)
      const suggested =
        reservation.amount_paid === 0
          ? reservation.down_payment_required || remaining
          : remaining
      setAmount(String(suggested))
      setMethodId(activeMethods[0]?.id ?? '')
      setReferenceNumber('')
      setNotes('')
      setFile(null)
    }
  }, [open, reservation])

  if (!reservation) return null

  const selectedMethod = activeMethods.find((m) => m.id === methodId)
  const remaining = Math.max(reservation.total_amount - reservation.amount_paid, 0)

  const handleSubmit = async () => {
    const parsedAmount = Number(amount)
    if (!methodId) {
      toast.error('Please select a payment method.')
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error('Enter a valid payment amount.')
      return
    }
    if (!referenceNumber.trim()) {
      toast.error('Please enter your transaction reference number.')
      return
    }

    setSubmitting(true)
    try {
      let uploaded: { path: string; url: string; name: string } | undefined
      if (file) {
        uploaded = await uploadPaymentReceiptFile(userId, file)
      }

      await submitPaymentProof({
        reservationId: reservation.id,
        paymentMethodId: methodId,
        amount: parsedAmount,
        referenceNumber: referenceNumber.trim(),
        notes: notes.trim() || undefined,
        filePath: uploaded?.path,
        fileUrl: uploaded?.url,
        fileName: uploaded?.name,
      })

      toast.success('Payment proof submitted for staff verification.')
      onSubmitted()
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit payment proof')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-sky-500" />
            Submit Payment Proof
          </DialogTitle>
          <DialogDescription>
            Reservation <strong>{reservation.reservation_code}</strong> • Remaining Balance:{' '}
            <strong>{formatCurrency(remaining)}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Payment Method</Label>
            <Select value={methodId} onValueChange={setMethodId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose payment method" />
              </SelectTrigger>
              <SelectContent>
                {activeMethods.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedMethod && (
            <div className="liquid-glass-subtle space-y-1 p-3.5 text-xs">
              <p className="font-semibold">
                {selectedMethod.account_name} — {selectedMethod.account_number}
              </p>
              <p className="text-muted-foreground">{selectedMethod.instructions}</p>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Amount Paid</Label>
              <Input
                type="number"
                step="0.01"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Reference Number</Label>
              <Input
                placeholder="e.g., GCASH-902184"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Upload Payment Receipt (Image or PDF)</Label>
            <label className="liquid-glass-subtle flex cursor-pointer items-center justify-between rounded-xl px-4 py-3 text-sm hover:brightness-105">
              <span className="truncate text-muted-foreground">
                {file ? file.name : 'Choose receipt screenshot or PDF...'}
              </span>
              <Upload className="h-4 w-4 shrink-0 text-sky-500" />
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="space-y-1.5">
            <Label>Notes (Optional)</Label>
            <Textarea
              placeholder="Sender account name or remarks..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit for Verification'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
