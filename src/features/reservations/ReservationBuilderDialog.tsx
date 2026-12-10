import { useEffect, useMemo, useState } from 'react'
import { differenceInCalendarDays, format } from 'date-fns'
import { toast } from 'sonner'
import {
  CalendarCheck2,
  CheckCircle2,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react'
import {
  checkItemAvailability,
  createReservationAtomic,
  type ResortCatalog,
} from '@/services/resortService'
import type { Reservation, ReservationItemType } from '@/types/database'
import { formatCurrency } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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

export interface SelectedBookingItem {
  item_type: ReservationItemType
  item_id: string
  name: string
  unit_price: number
  quantity: number
  is_nightly?: boolean
}

interface ReservationBuilderDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  catalog: ResortCatalog
  customerId: string
  initialItem?: SelectedBookingItem | null
  customerOptions?: { id: string; full_name: string; email: string }[]
  onCreated: (reservation: Reservation) => void
}

export function ReservationBuilderDialog({
  open,
  onOpenChange,
  catalog,
  customerId,
  initialItem,
  customerOptions,
  onCreated,
}: ReservationBuilderDialogProps) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const tomorrow = format(new Date(Date.now() + 86400000), 'yyyy-MM-dd')

  const [targetCustomerId, setTargetCustomerId] = useState(customerId)
  const [checkInDate, setCheckInDate] = useState(today)
  const [checkOutDate, setCheckOutDate] = useState(tomorrow)
  const [startTime, setStartTime] = useState('09:00')
  const [endTime, setEndTime] = useState('17:00')
  const [guestCount, setGuestCount] = useState(2)
  const [eventType, setEventType] = useState('')
  const [specialRequests, setSpecialRequests] = useState('')
  const [items, setItems] = useState<SelectedBookingItem[]>([])
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([])
  const [addType, setAddType] = useState<ReservationItemType>('room')
  const [addItemId, setAddItemId] = useState('')
  const [checkingAvail, setCheckingAvail] = useState(false)
  const [availResult, setAvailResult] = useState<{ ok: boolean; msg: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (open) {
      setTargetCustomerId(customerId)
      setAvailResult(null)
      setSelectedServiceIds([])
      setSpecialRequests('')
      setEventType('')
      setItems(initialItem ? [initialItem] : [])
    }
  }, [open, initialItem, customerId])

  const nights = useMemo(() => {
    const diff = differenceInCalendarDays(new Date(checkOutDate), new Date(checkInDate))
    return Math.max(diff, 1)
  }, [checkInDate, checkOutDate])

  const addableCatalogItems = useMemo(() => {
    switch (addType) {
      case 'room':
        return catalog.rooms
          .filter((r) => r.status === 'available')
          .map((r) => ({ id: r.id, name: r.name, price: r.rate_per_night, is_nightly: true }))
      case 'pool':
        return catalog.pools
          .filter((p) => p.status === 'available')
          .map((p) => ({ id: p.id, name: p.name, price: p.day_pass_rate, is_nightly: false }))
      case 'facility':
        return catalog.facilities
          .filter((f) => f.status === 'available')
          .map((f) => ({ id: f.id, name: f.name, price: f.rate, is_nightly: false }))
      case 'venue':
        return catalog.venues
          .filter((v) => v.status === 'available')
          .map((v) => ({ id: v.id, name: v.name, price: v.base_rate, is_nightly: false }))
      case 'package':
        return catalog.packages
          .filter((p) => p.is_available)
          .map((p) => ({ id: p.id, name: p.name, price: p.price, is_nightly: false }))
      default:
        return []
    }
  }, [addType, catalog])

  useEffect(() => {
    if (addableCatalogItems.length > 0 && !addableCatalogItems.some((i) => i.id === addItemId)) {
      setAddItemId(addableCatalogItems[0].id)
    }
  }, [addableCatalogItems, addItemId])

  const handleAddItem = () => {
    const found = addableCatalogItems.find((i) => i.id === addItemId)
    if (!found) return
    if (items.some((it) => it.item_type === addType && it.item_id === found.id)) {
      toast.info('This item is already in your reservation summary.')
      return
    }
    setItems((prev) => [
      ...prev,
      {
        item_type: addType,
        item_id: found.id,
        name: found.name,
        unit_price: found.price,
        quantity: 1,
        is_nightly: found.is_nightly,
      },
    ])
    setAvailResult(null)
  }

  const toggleService = (serviceId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]
    )
  }

  const taxPct = catalog.settings?.tax_percentage ?? 12
  const dpPct = catalog.settings?.down_payment_percentage ?? 30

  const pricing = useMemo(() => {
    const itemSubtotal = items.reduce((sum, item) => {
      const units = item.item_type === 'room' ? nights : 1
      return sum + item.unit_price * item.quantity * units
    }, 0)

    const servicesSubtotal = selectedServiceIds.reduce((sum, sid) => {
      const svc = catalog.services.find((s) => s.id === sid)
      return sum + (svc?.price ?? 0)
    }, 0)

    const subtotal = itemSubtotal + servicesSubtotal
    const tax = Number(((subtotal * taxPct) / 100).toFixed(2))
    const total = Number((subtotal + tax).toFixed(2))
    const downPayment = Number(((total * dpPct) / 100).toFixed(2))
    return { subtotal, tax, total, downPayment }
  }, [items, selectedServiceIds, catalog.services, nights, taxPct, dpPct])

  const handleCheckAvailability = async () => {
    if (items.length === 0) {
      toast.error('Select at least one room, pool, facility, venue, or package first.')
      return
    }
    setCheckingAvail(true)
    try {
      for (const item of items) {
        if (item.item_type === 'package' || item.item_type === 'service') continue
        const res = await checkItemAvailability(
          item.item_type,
          item.item_id,
          checkInDate,
          checkOutDate
        )
        if (!res.available) {
          setAvailResult({ ok: false, msg: `${item.name}: ${res.reason ?? 'Unavailable'}` })
          return
        }
        if (
          (item.item_type === 'pool' || item.item_type === 'facility') &&
          guestCount > res.remaining_capacity
        ) {
          setAvailResult({
            ok: false,
            msg: `${item.name}: Only ${res.remaining_capacity} guest slots remaining.`,
          })
          return
        }
      }
      setAvailResult({
        ok: true,
        msg: 'All selected items are available for your chosen dates!',
      })
    } catch (err) {
      setAvailResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to verify availability',
      })
    } finally {
      setCheckingAvail(false)
    }
  }

  const handleSubmit = async () => {
    if (items.length === 0) {
      toast.error('Please add at least one resort accommodation, facility, venue, or package.')
      return
    }
    if (checkOutDate < checkInDate) {
      toast.error('Check-out date cannot be before check-in date.')
      return
    }
    setSubmitting(true)
    try {
      const allItems = [
        ...items.map((it) => ({
          item_type: it.item_type,
          item_id: it.item_id,
          quantity: it.quantity,
        })),
        ...selectedServiceIds.map((sid) => ({
          item_type: 'service' as ReservationItemType,
          item_id: sid,
          quantity: 1,
        })),
      ]

      const uniqueTypes = new Set(items.map((i) => i.item_type))
      const reservationType =
        uniqueTypes.size > 1
          ? 'mixed'
          : items[0].item_type === 'room'
          ? 'accommodation'
          : items[0].item_type === 'venue'
          ? 'event'
          : (items[0].item_type as 'pool' | 'facility' | 'package')

      const created = await createReservationAtomic({
        customerId: targetCustomerId,
        reservationType,
        checkInDate,
        checkOutDate,
        guestCount,
        items: allItems,
        eventType: eventType || undefined,
        startTime: items.some((i) => i.item_type === 'venue' || i.item_type === 'facility')
          ? startTime
          : undefined,
        endTime: items.some((i) => i.item_type === 'venue' || i.item_type === 'facility')
          ? endTime
          : undefined,
        specialRequests: specialRequests || undefined,
      })

      toast.success(`Reservation ${created.reservation_code} created!`)
      onCreated(created)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create reservation')
    } finally {
      setSubmitting(false)
    }
  }

  const hasVenue = items.some((i) => i.item_type === 'venue')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarCheck2 className="h-5 w-5 text-sky-500" />
            New Resort Reservation
          </DialogTitle>
          <DialogDescription>
            Server-side availability locking prevents double bookings and computes verified totals.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-2">
          {customerOptions && customerOptions.length > 0 && (
            <div className="space-y-1.5">
              <Label>Customer Account</Label>
              <Select value={targetCustomerId} onValueChange={setTargetCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {customerOptions.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name} ({c.email})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Dates & Guests */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Check-In / Event Date</Label>
              <Input
                type="date"
                min={today}
                value={checkInDate}
                onChange={(e) => {
                  setCheckInDate(e.target.value)
                  if (e.target.value > checkOutDate) setCheckOutDate(e.target.value)
                  setAvailResult(null)
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Check-Out Date</Label>
              <Input
                type="date"
                min={checkInDate}
                value={checkOutDate}
                onChange={(e) => {
                  setCheckOutDate(e.target.value)
                  setAvailResult(null)
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1">
                <Users className="h-3.5 w-3.5" /> Guests
              </Label>
              <Input
                type="number"
                min={1}
                max={500}
                value={guestCount}
                onChange={(e) => {
                  setGuestCount(Math.max(1, Number(e.target.value) || 1))
                  setAvailResult(null)
                }}
              />
            </div>
          </div>

          {hasVenue && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Event Type</Label>
                <Select value={eventType} onValueChange={setEventType}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select event type" />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      'Weddings',
                      'Birthdays',
                      'Corporate Events',
                      'Seminars',
                      'Family Gatherings',
                      'Debut Celebrations',
                      'Anniversaries',
                    ].map((ev) => (
                      <SelectItem key={ev} value={ev}>
                        {ev}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Start Time</Label>
                <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>End Time</Label>
                <Input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
          )}

          {/* Add Accommodation / Facility / Venue / Package */}
          <div className="liquid-glass-subtle space-y-3 p-4">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              Add Accommodations, Pools, Venues or Packages
            </Label>
            <div className="grid gap-2 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <Select
                  value={addType}
                  onValueChange={(v) => setAddType(v as ReservationItemType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="room">Accommodation</SelectItem>
                    <SelectItem value="pool">Swimming Pool</SelectItem>
                    <SelectItem value="facility">Resort Facility</SelectItem>
                    <SelectItem value="venue">Event Venue</SelectItem>
                    <SelectItem value="package">Resort Package</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-6">
                <Select value={addItemId} onValueChange={setAddItemId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose item" />
                  </SelectTrigger>
                  <SelectContent>
                    {addableCatalogItems.map((it) => (
                      <SelectItem key={it.id} value={it.id}>
                        {it.name} ({formatCurrency(it.price)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="sm:col-span-2">
                <Button type="button" variant="outline" className="w-full" onClick={handleAddItem}>
                  <Plus className="h-4 w-4" />
                  Add
                </Button>
              </div>
            </div>

            {items.length > 0 && (
              <div className="space-y-2 pt-2">
                {items.map((item) => (
                  <div
                    key={`${item.item_type}-${item.item_id}`}
                    className="flex items-center justify-between rounded-xl border border-white/40 bg-white/50 px-3 py-2 text-sm dark:border-white/10 dark:bg-slate-900/50"
                  >
                    <div>
                      <p className="font-medium">{item.name}</p>
                      <p className="text-xs text-muted-foreground capitalize">
                        {item.item_type} • {formatCurrency(item.unit_price)}
                        {item.item_type === 'room' ? ` × ${nights} night(s)` : ''}
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setItems((prev) =>
                          prev.filter(
                            (p) => !(p.item_type === item.item_type && p.item_id === item.item_id)
                          )
                        )
                      }
                    >
                      <Trash2 className="h-4 w-4 text-rose-500" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleCheckAvailability}
                disabled={checkingAvail || items.length === 0}
              >
                {checkingAvail && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Check Real-Time Availability
              </Button>
              {availResult && (
                <Badge variant={availResult.ok ? 'success' : 'destructive'}>
                  {availResult.ok ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  {availResult.msg}
                </Badge>
              )}
            </div>
          </div>

          {/* Additional Services */}
          {catalog.services.filter((s) => s.is_active).length > 0 && (
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-cyan-500" /> Additional Resort Services
              </Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {catalog.services
                  .filter((s) => s.is_active)
                  .map((svc) => {
                    const checked = selectedServiceIds.includes(svc.id)
                    return (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => toggleService(svc.id)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition-all ${
                          checked
                            ? 'border-sky-500 bg-sky-500/10'
                            : 'border-white/50 bg-white/40 hover:bg-white/60 dark:border-white/10 dark:bg-slate-900/40'
                        }`}
                      >
                        <div className="pr-2">
                          <p className="font-semibold">{svc.name}</p>
                          <p className="text-muted-foreground">{svc.category}</p>
                        </div>
                        <span className="shrink-0 font-semibold">{formatCurrency(svc.price)}</span>
                      </button>
                    )
                  })}
              </div>
            </div>
          )}

          {/* Special Requests */}
          <div className="space-y-1.5">
            <Label>Special Requests / Notes</Label>
            <Textarea
              placeholder="Early check-in preference, dietary notes, anniversary setup..."
              value={specialRequests}
              onChange={(e) => setSpecialRequests(e.target.value)}
            />
          </div>

          {/* Summary Box */}
          <div className="liquid-glass-subtle space-y-1.5 p-4 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>Subtotal</span>
              <span>{formatCurrency(pricing.subtotal)}</span>
            </div>
            <div className="flex justify-between text-muted-foreground">
              <span>Resort Tax ({taxPct}%)</span>
              <span>{formatCurrency(pricing.tax)}</span>
            </div>
            <div className="flex justify-between border-t border-border/50 pt-1.5 text-base font-bold">
              <span>Estimated Total</span>
              <span>{formatCurrency(pricing.total)}</span>
            </div>
            <div className="flex justify-between text-xs text-sky-600 dark:text-sky-300">
              <span>Required Down Payment ({dpPct}%)</span>
              <span>{formatCurrency(pricing.downPayment)}</span>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSubmit} disabled={submitting || items.length === 0}>
            {submitting ? 'Submitting...' : 'Confirm & Submit Reservation'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
