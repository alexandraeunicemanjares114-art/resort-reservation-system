import { useCallback, useEffect, useMemo, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { format } from 'date-fns'
import { toast } from 'sonner'
import {
  BedDouble,
  BellPlus,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  LogIn,
  LogOut as LogOutIcon,
  MessageSquare,
  Plus,
  Search,
  Wrench,
  XCircle,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '@/layouts/DashboardLayout'
import { useAuth } from '@/features/authentication/AuthContext'
import {
  fetchAllPayments,
  fetchAllReservations,
  fetchInquiries,
  fetchMaintenanceRequests,
  fetchResortCatalog,
  getReceiptSignedUrl,
  updateReservationStatus,
  verifyPayment,
  type ResortCatalog,
} from '@/services/resortService'
import { supabase } from '@/lib/supabase'
import type {
  CustomerInquiry,
  MaintenanceRequest,
  Payment,
  Profile,
  Reservation,
} from '@/types/database'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { AvailabilityBadge, PaymentStatusBadge, ReservationStatusBadge } from '@/lib/statusBadges'
import { StatCard } from '@/components/ui/stat-card'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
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
import { ReservationBuilderDialog } from '@/features/reservations/ReservationBuilderDialog'

const staffNav: NavItem[] = [
  { to: '/staff', label: 'Operations', icon: LayoutDashboard, end: true },
  { to: '/staff/reservations', label: 'Reservations', icon: CalendarCheck2 },
  { to: '/staff/payments', label: 'Verify Payments', icon: CreditCard },
  { to: '/staff/schedules', label: 'Rooms & Schedules', icon: BedDouble },
  { to: '/staff/support', label: 'Inquiries & Maint.', icon: Wrench },
]

export default function StaffPortal() {
  const { user, staffPermissions } = useAuth()
  const [catalog, setCatalog] = useState<ResortCatalog | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [inquiries, setInquiries] = useState<CustomerInquiry[]>([])
  const [maintenance, setMaintenance] = useState<MaintenanceRequest[]>([])
  const [customers, setCustomers] = useState<Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>[]>([])
  const [loading, setLoading] = useState(true)
  const [bookingOpen, setBookingOpen] = useState(false)

  const loadAll = useCallback(async () => {
    try {
      const [cat, resList, payList, inqList, maintList, custProfiles] = await Promise.all([
        fetchResortCatalog(),
        fetchAllReservations(),
        fetchAllPayments(),
        fetchInquiries(),
        fetchMaintenanceRequests(),
        supabase.from('profiles').select('id, full_name, email, phone').order('full_name'),
      ])
      setCatalog(cat)
      setReservations(resList)
      setPayments(payList)
      setInquiries(inqList)
      setMaintenance(maintList)
      setCustomers((custProfiles.data as Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>[]) ?? [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load staff operations')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  return (
    <DashboardLayout portalLabel="Staff Operations" navItems={staffNav}>
      {loading || !catalog || !user ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 w-full rounded-2xl" />
          ))}
        </div>
      ) : (
        <Routes>
          <Route
            index
            element={
              <StaffOverview
                catalog={catalog}
                reservations={reservations}
                payments={payments}
                maintenance={maintenance}
                inquiries={inquiries}
              />
            }
          />
          <Route
            path="reservations"
            element={
              <StaffReservationsView
                reservations={reservations}
                canCreate={staffPermissions?.can_create_reservations ?? true}
                canCheckInOut={staffPermissions?.can_manage_checkin_checkout ?? true}
                onNewReservation={() => setBookingOpen(true)}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="payments"
            element={
              <StaffPaymentsView
                payments={payments}
                canVerify={staffPermissions?.can_verify_payments ?? true}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="schedules"
            element={
              <StaffSchedulesView
                catalog={catalog}
                reservations={reservations}
                customers={customers}
              />
            }
          />
          <Route
            path="support"
            element={
              <StaffSupportMaintenanceView
                userId={user.id}
                catalog={catalog}
                inquiries={inquiries}
                maintenance={maintenance}
                customers={customers}
                canManageInquiries={staffPermissions?.can_manage_inquiries ?? true}
                canRecordMaint={staffPermissions?.can_record_maintenance ?? true}
                onRefresh={loadAll}
              />
            }
          />
        </Routes>
      )}

      {catalog && user && (
        <ReservationBuilderDialog
          open={bookingOpen}
          onOpenChange={setBookingOpen}
          catalog={catalog}
          customerId={customers[0]?.id ?? user.id}
          customerOptions={customers.map((c) => ({
            id: c.id,
            full_name: c.full_name || c.email,
            email: c.email,
          }))}
          onCreated={loadAll}
        />
      )}
    </DashboardLayout>
  )
}

function StaffOverview({
  catalog,
  reservations,
  payments,
  maintenance,
  inquiries,
}: {
  catalog: ResortCatalog
  reservations: Reservation[]
  payments: Payment[]
  maintenance: MaintenanceRequest[]
  inquiries: CustomerInquiry[]
}) {
  const today = format(new Date(), 'yyyy-MM-dd')
  const todayReservations = reservations.filter(
    (r) => r.check_in_date === today || r.check_out_date === today
  )
  const pendingRes = reservations.filter((r) =>
    ['pending', 'awaiting_payment', 'payment_verification'].includes(r.status)
  )
  const pendingPayments = payments.filter((p) => p.status === 'awaiting_verification')
  const occupiedRooms = catalog.rooms.filter((r) => r.status === 'occupied').length
  const totalRooms = Math.max(catalog.rooms.filter((r) => r.status !== 'archived').length, 1)
  const openMaint = maintenance.filter((m) => m.status !== 'resolved').length

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Today's Arrivals/Deps"
          value={todayReservations.length}
          subtitle={`${reservations.filter((r) => r.check_in_date === today).length} check-ins today`}
          icon={CalendarClock}
          tone="ocean"
        />
        <StatCard
          title="Pending Reservations"
          value={pendingRes.length}
          subtitle="Needs confirmation or payment"
          icon={CalendarCheck2}
          tone="sand"
        />
        <StatCard
          title="Payment Verifications"
          value={pendingPayments.length}
          subtitle="Receipts awaiting review"
          icon={CreditCard}
          tone="aqua"
        />
        <StatCard
          title="Room Occupancy"
          value={`${occupiedRooms}/${totalRooms}`}
          subtitle={`${openMaint} open maintenance • ${inquiries.filter((i) => i.status !== 'resolved').length} inquiries`}
          icon={BedDouble}
          tone="tropical"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Daily Check-In &amp; Check-Out Queue</CardTitle>
            <CardDescription>Confirmed and currently checked-in stays</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {reservations
              .filter((r) => ['confirmed', 'checked_in'].includes(r.status))
              .slice(0, 6)
              .map((r) => (
                <div
                  key={r.id}
                  className="liquid-glass-subtle flex items-center justify-between gap-3 p-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {r.profiles?.full_name || 'Guest'} •{' '}
                      <span className="font-mono text-xs">{r.reservation_code}</span>
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(r.check_in_date)} → {formatDate(r.check_out_date)}
                    </p>
                  </div>
                  <ReservationStatusBadge status={r.status} />
                </div>
              ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Pending Payment Verification Requests</CardTitle>
            <CardDescription>Latest customer receipt uploads</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {pendingPayments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No pending payment receipts.</p>
            ) : (
              pendingPayments.slice(0, 6).map((p) => (
                <div
                  key={p.id}
                  className="liquid-glass-subtle flex items-center justify-between gap-3 p-3.5 text-sm"
                >
                  <div>
                    <p className="font-semibold">
                      {p.profiles?.full_name || 'Guest'} • {p.payment_method_name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Ref: {p.reference_number || '—'} • {formatDateTime(p.created_at)}
                    </p>
                  </div>
                  <span className="font-bold">{formatCurrency(p.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function StaffReservationsView({
  reservations,
  canCreate,
  canCheckInOut,
  onNewReservation,
  onRefresh,
}: {
  reservations: Reservation[]
  canCreate: boolean
  canCheckInOut: boolean
  onNewReservation: () => void
  onRefresh: () => Promise<void>
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [checkInTarget, setCheckInTarget] = useState<Reservation | null>(null)
  const [keycard, setKeycard] = useState('')
  const [rejectTarget, setRejectTarget] = useState<Reservation | null>(null)
  const [busy, setBusy] = useState(false)

  const filtered = useMemo(() => {
    return reservations.filter((r) => {
      const q = search.toLowerCase()
      const matchesQ =
        r.reservation_code.toLowerCase().includes(q) ||
        (r.profiles?.full_name ?? '').toLowerCase().includes(q) ||
        (r.profiles?.email ?? '').toLowerCase().includes(q)
      const matchesStatus = statusFilter === 'all' || r.status === statusFilter
      return matchesQ && matchesStatus
    })
  }, [reservations, search, statusFilter])

  const handleStatusChange = async (
    res: Reservation,
    next: Parameters<typeof updateReservationStatus>[1],
    opts?: Parameters<typeof updateReservationStatus>[2]
  ) => {
    setBusy(true)
    try {
      await updateReservationStatus(res.id, next, opts)
      toast.success(`Reservation ${res.reservation_code} updated to ${next.replace('_', ' ')}.`)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Status update failed')
    } finally {
      setBusy(false)
      setCheckInTarget(null)
      setRejectTarget(null)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reservation Operations</h1>
          <p className="text-sm text-muted-foreground">
            Confirm requests, process check-ins/check-outs, and create walk-in bookings.
          </p>
        </div>
        {canCreate && (
          <Button onClick={onNewReservation}>
            <Plus className="h-4 w-4" /> Create Walk-In Reservation
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by code, guest name, or email..."
            className="pl-10"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Filter status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="awaiting_payment">Awaiting Payment</SelectItem>
            <SelectItem value="payment_verification">Verifying Payment</SelectItem>
            <SelectItem value="confirmed">Confirmed</SelectItem>
            <SelectItem value="checked_in">Checked In</SelectItem>
            <SelectItem value="checked_out">Checked Out</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="cancelled">Cancelled</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        {filtered.map((r) => (
          <Card key={r.id}>
            <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold">{r.reservation_code}</span>
                  <ReservationStatusBadge status={r.status} />
                  <PaymentStatusBadge status={r.payment_status} />
                </div>
                <p className="text-sm font-medium">
                  {r.profiles?.full_name || 'Guest'} ({r.profiles?.email})
                </p>
                <p className="text-xs text-muted-foreground">
                  {(r.reservation_items ?? []).map((i) => i.item_name).join(', ')} •{' '}
                  {formatDate(r.check_in_date)} → {formatDate(r.check_out_date)} ({r.guest_count}{' '}
                  guests)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-2 text-right">
                  <p className="text-sm font-bold">{formatCurrency(r.total_amount)}</p>
                  <p className="text-xs text-muted-foreground">
                    Paid {formatCurrency(r.amount_paid)}
                  </p>
                </div>

                {['pending', 'awaiting_payment', 'payment_verification'].includes(r.status) && (
                  <>
                    <Button
                      size="sm"
                      variant="tropical"
                      disabled={busy}
                      onClick={() => handleStatusChange(r, 'confirmed', { note: 'Confirmed by staff' })}
                    >
                      <CheckCircle2 className="h-4 w-4" /> Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setRejectTarget(r)}
                    >
                      <XCircle className="h-4 w-4" /> Reject
                    </Button>
                  </>
                )}

                {r.status === 'confirmed' && canCheckInOut && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setKeycard('')
                      setCheckInTarget(r)
                    }}
                  >
                    <LogIn className="h-4 w-4" /> Check In
                  </Button>
                )}

                {r.status === 'checked_in' && canCheckInOut && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() =>
                      handleStatusChange(r, 'checked_out', { note: 'Room inspected and checked out' })
                    }
                  >
                    <LogOutIcon className="h-4 w-4" /> Check Out
                  </Button>
                )}

                {r.status === 'checked_out' && (
                  <Button
                    size="sm"
                    variant="tropical"
                    disabled={busy}
                    onClick={() => handleStatusChange(r, 'completed', { note: 'Stay completed' })}
                  >
                    Complete
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Check-In Modal */}
      <Dialog open={Boolean(checkInTarget)} onOpenChange={(o) => !o && setCheckInTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Process Guest Check-In</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              Checking in <strong>{checkInTarget?.profiles?.full_name}</strong> (
              {checkInTarget?.reservation_code})
            </p>
            <div className="space-y-1.5">
              <Label>Keycard / Wristband Number</Label>
              <Input
                placeholder="e.g., KC-204"
                value={keycard}
                onChange={(e) => setKeycard(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckInTarget(null)}>
              Cancel
            </Button>
            <Button
              disabled={busy}
              onClick={() =>
                checkInTarget &&
                handleStatusChange(checkInTarget, 'checked_in', {
                  keycardNumber: keycard,
                  note: 'Checked in at front desk',
                })
              }
            >
              Confirm Check-In
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        onOpenChange={(o) => !o && setRejectTarget(null)}
        title="Reject Reservation Request"
        description={`Reject ${rejectTarget?.reservation_code}? The customer will be notified and dates will be released.`}
        confirmLabel="Reject Reservation"
        destructive
        loading={busy}
        onConfirm={() => {
          if (rejectTarget) {
            return handleStatusChange(rejectTarget, 'rejected', {
              note: 'Rejected by resort staff',
            })
          }
        }}
      />
    </div>
  )
}

function StaffPaymentsView({
  payments,
  canVerify,
  onRefresh,
}: {
  payments: Payment[]
  canVerify: boolean
  onRefresh: () => Promise<void>
}) {
  const [rejectTarget, setRejectTarget] = useState<Payment | null>(null)
  const [reason, setReason] = useState('Unclear or mismatched receipt reference')
  const [busy, setBusy] = useState(false)

  const handleOpenReceipt = async (path: string) => {
    const url = await getReceiptSignedUrl(path)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
    else toast.error('Unable to generate receipt preview URL')
  }

  const handleVerify = async (payment: Payment, approved: boolean, rejReason?: string) => {
    setBusy(true)
    try {
      await verifyPayment(payment.id, approved, rejReason)
      toast.success(approved ? 'Payment verified!' : 'Payment rejected.')
      setRejectTarget(null)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Verification failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Payment Verification Queue</h1>
        <p className="text-sm text-muted-foreground">
          Review uploaded receipts before marking reservations confirmed or paid.
        </p>
      </div>

      <div className="space-y-3">
        {payments.map((p) => (
          <Card key={p.id}>
            <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold">
                    {p.reservations?.reservation_code ?? '—'}
                  </span>
                  <PaymentStatusBadge status={p.status} />
                  <Badge variant="secondary">{p.payment_method_name}</Badge>
                </div>
                <p className="text-sm font-medium">
                  {p.profiles?.full_name || 'Guest'} • Ref: {p.reference_number || 'None'}
                </p>
                <p className="text-xs text-muted-foreground">
                  Submitted {formatDateTime(p.created_at)}
                  {p.notes ? ` • "${p.notes}"` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <span className="mr-2 text-base font-bold">{formatCurrency(p.amount)}</span>
                {(p.payment_receipts ?? []).map((rec) => (
                  <Button
                    key={rec.id}
                    size="sm"
                    variant="outline"
                    onClick={() => handleOpenReceipt(rec.file_path)}
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> View Receipt
                  </Button>
                ))}

                {canVerify && p.status === 'awaiting_verification' && (
                  <>
                    <Button
                      size="sm"
                      variant="tropical"
                      disabled={busy}
                      onClick={() => handleVerify(p, true)}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setRejectTarget(p)}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={Boolean(rejectTarget)} onOpenChange={(o) => !o && setRejectTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reject Payment Submission</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Rejection Reason</Label>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={busy}
              onClick={() => rejectTarget && handleVerify(rejectTarget, false, reason)}
            >
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function StaffSchedulesView({
  catalog,
  reservations,
  customers,
}: {
  catalog: ResortCatalog
  reservations: Reservation[]
  customers: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>[]
}) {
  const eventReservations = reservations.filter((r) => r.reservation_type === 'event' || r.event_type)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Live Room Availability &amp; Occupancy</CardTitle>
          <CardDescription>Current status of all resort accommodations</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {catalog.rooms.map((room) => (
            <div key={room.id} className="liquid-glass-subtle flex items-center justify-between p-4">
              <div>
                <p className="text-sm font-semibold">{room.name}</p>
                <p className="text-xs text-muted-foreground">
                  Room #{room.room_number || '—'} • Cap {room.capacity}
                </p>
              </div>
              <AvailabilityBadge status={room.status} />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Facility &amp; Pool Operating Schedules</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {catalog.pools.map((p) => (
              <div key={p.id} className="liquid-glass-subtle flex justify-between p-3 text-xs">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-muted-foreground">{p.operating_hours}</p>
                </div>
                <AvailabilityBadge status={p.status} />
              </div>
            ))}
            {catalog.facilities.map((f) => (
              <div key={f.id} className="liquid-glass-subtle flex justify-between p-3 text-xs">
                <div>
                  <p className="font-semibold">{f.name}</p>
                  <p className="text-muted-foreground">{f.operating_hours}</p>
                </div>
                <AvailabilityBadge status={f.status} />
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Upcoming Event Hall Schedule</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {eventReservations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No scheduled events yet.</p>
            ) : (
              eventReservations.map((ev) => (
                <div key={ev.id} className="liquid-glass-subtle flex justify-between p-3 text-xs">
                  <div>
                    <p className="font-semibold">
                      {ev.event_type || 'Event'} ({ev.reservation_code})
                    </p>
                    <p className="text-muted-foreground">
                      {formatDate(ev.check_in_date)} • {ev.guest_count} guests
                    </p>
                  </div>
                  <ReservationStatusBadge status={ev.status} />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Customer Directory (Operational View)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2">Phone</th>
              </tr>
            </thead>
            <tbody>
              {customers.slice(0, 15).map((c) => (
                <tr key={c.id} className="border-b border-border/40 last:border-0">
                  <td className="py-2.5 pr-4 font-medium">{c.full_name || 'Guest'}</td>
                  <td className="py-2.5 pr-4 text-xs">{c.email}</td>
                  <td className="py-2.5 text-xs">{c.phone || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}

function StaffSupportMaintenanceView({
  userId,
  catalog,
  inquiries,
  maintenance,
  customers,
  canManageInquiries,
  canRecordMaint,
  onRefresh,
}: {
  userId: string
  catalog: ResortCatalog
  inquiries: CustomerInquiry[]
  maintenance: MaintenanceRequest[]
  customers: Pick<Profile, 'id' | 'full_name' | 'email' | 'phone'>[]
  canManageInquiries: boolean
  canRecordMaint: boolean
  onRefresh: () => Promise<void>
}) {
  const [targetType, setTargetType] = useState<'room' | 'pool' | 'facility' | 'venue' | 'general'>('room')
  const [targetName, setTargetName] = useState(catalog.rooms[0]?.name || 'General Area')
  const [maintTitle, setMaintTitle] = useState('')
  const [maintDesc, setMaintDesc] = useState('')
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium')
  const [savingMaint, setSavingMaint] = useState(false)

  const [replyText, setReplyText] = useState<Record<string, string>>({})
  const [notifCustomerId, setNotifCustomerId] = useState(customers[0]?.id ?? '')
  const [notifTitle, setNotifTitle] = useState('')
  const [notifMessage, setNotifMessage] = useState('')

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!maintTitle.trim() || !maintDesc.trim()) {
      toast.error('Please enter maintenance title and details.')
      return
    }
    setSavingMaint(true)
    try {
      const { error } = await supabase.from('maintenance_requests').insert({
        target_type: targetType,
        target_name: targetName,
        title: maintTitle.trim(),
        description: maintDesc.trim(),
        priority,
        reported_by: userId,
      })
      if (error) throw error
      toast.success('Maintenance request recorded.')
      setMaintTitle('')
      setMaintDesc('')
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create maintenance request')
    } finally {
      setSavingMaint(false)
    }
  }

  const handleResolveMaint = async (id: string, nextStatus: 'in_progress' | 'resolved') => {
    const { error } = await supabase
      .from('maintenance_requests')
      .update({
        status: nextStatus,
        resolved_at: nextStatus === 'resolved' ? new Date().toISOString() : null,
      })
      .eq('id', id)
    if (error) toast.error(error.message)
    else {
      toast.success('Maintenance status updated.')
      await onRefresh()
    }
  }

  const handleReplyInquiry = async (inq: CustomerInquiry) => {
    const text = replyText[inq.id]?.trim()
    if (!text) return
    const { error } = await supabase
      .from('customer_inquiries')
      .update({
        staff_reply: text,
        status: 'resolved',
        replied_by: userId,
        replied_at: new Date().toISOString(),
      })
      .eq('id', inq.id)
    if (error) toast.error(error.message)
    else {
      toast.success('Inquiry replied & resolved.')
      await onRefresh()
    }
  }

  const handleSendNotification = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!notifCustomerId || !notifTitle.trim() || !notifMessage.trim()) return
    const { error } = await supabase.from('notifications').insert({
      user_id: notifCustomerId,
      title: notifTitle.trim(),
      message: notifMessage.trim(),
      category: 'staff_message',
      action_url: '/customer/reservations',
    })
    if (error) toast.error(error.message)
    else {
      toast.success('Customer notification sent!')
      setNotifTitle('')
      setNotifMessage('')
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Maintenance */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-5 w-5 text-amber-500" /> Maintenance Requests
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {canRecordMaint && (
            <form onSubmit={handleCreateMaintenance} className="space-y-3">
              <div className="grid gap-2 sm:grid-cols-2">
                <Select
                  value={targetType}
                  onValueChange={(v) => setTargetType(v as typeof targetType)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="room">Room</SelectItem>
                    <SelectItem value="pool">Swimming Pool</SelectItem>
                    <SelectItem value="facility">Facility</SelectItem>
                    <SelectItem value="venue">Event Venue</SelectItem>
                    <SelectItem value="general">General</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={priority} onValueChange={(v) => setPriority(v as typeof priority)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Input
                placeholder="Target room/facility name"
                value={targetName}
                onChange={(e) => setTargetName(e.target.value)}
              />
              <Input
                placeholder="Issue title (e.g., AC thermostat inspection)"
                value={maintTitle}
                onChange={(e) => setMaintTitle(e.target.value)}
              />
              <Textarea
                placeholder="Describe issue details..."
                value={maintDesc}
                onChange={(e) => setMaintDesc(e.target.value)}
              />
              <Button type="submit" disabled={savingMaint}>
                Record Maintenance Request
              </Button>
            </form>
          )}

          <div className="space-y-2.5">
            {maintenance.map((m) => (
              <div key={m.id} className="liquid-glass-subtle space-y-2 p-3.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">
                    {m.title} ({m.target_name})
                  </span>
                  <Badge variant={m.status === 'resolved' ? 'success' : 'warning'}>
                    {m.status}
                  </Badge>
                </div>
                <p className="text-muted-foreground">{m.description}</p>
                {m.status !== 'resolved' && canRecordMaint && (
                  <div className="flex gap-2">
                    {m.status === 'open' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleResolveMaint(m.id, 'in_progress')}
                      >
                        Start Work
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="tropical"
                      onClick={() => handleResolveMaint(m.id, 'resolved')}
                    >
                      Mark Resolved
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Customer Inquiries & Direct Notifications */}
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-sky-500" /> Customer Inquiries
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {inquiries.length === 0 ? (
              <p className="text-sm text-muted-foreground">No customer inquiries yet.</p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="liquid-glass-subtle space-y-2 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">
                      {inq.subject} — {inq.sender_name}
                    </span>
                    <Badge variant={inq.status === 'resolved' ? 'success' : 'warning'}>
                      {inq.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{inq.message}</p>
                  {inq.staff_reply ? (
                    <p className="rounded-lg bg-sky-500/10 p-2">Reply: {inq.staff_reply}</p>
                  ) : (
                    canManageInquiries && (
                      <div className="flex gap-2 pt-1">
                        <Input
                          placeholder="Write reply..."
                          value={replyText[inq.id] ?? ''}
                          onChange={(e) =>
                            setReplyText((prev) => ({ ...prev, [inq.id]: e.target.value }))
                          }
                        />
                        <Button size="sm" onClick={() => handleReplyInquiry(inq)}>
                          Reply
                        </Button>
                      </div>
                    )
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellPlus className="h-5 w-5 text-emerald-500" /> Send Customer Notification
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSendNotification} className="space-y-3">
              <Select value={notifCustomerId} onValueChange={setNotifCustomerId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name || c.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                placeholder="Notification title"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
              />
              <Textarea
                placeholder="Message to guest..."
                value={notifMessage}
                onChange={(e) => setNotifMessage(e.target.value)}
              />
              <Button type="submit" variant="tropical">
                Send Notification
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
