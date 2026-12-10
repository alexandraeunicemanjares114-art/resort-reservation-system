import { useCallback, useEffect, useMemo, useState } from 'react'
import { Route, Routes, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  BedDouble,
  CalendarDays,
  CalendarPlus,
  Compass,
  CreditCard,
  LayoutDashboard,
  MessageSquare,
  Package,
  PartyPopper,
  ReceiptText,
  Search,
  Sparkles,
  Star,
  UserCircle2,
  Waves,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '@/layouts/DashboardLayout'
import { useAuth } from '@/features/authentication/AuthContext'
import { useTheme, type ThemePreference } from '@/features/theme/ThemeContext'
import {
  fetchCustomerPayments,
  fetchCustomerReservations,
  fetchInquiries,
  fetchResortCatalog,
  updateReservationStatus,
  type ResortCatalog,
} from '@/services/resortService'
import { supabase } from '@/lib/supabase'
import type { CustomerInquiry, Payment, Reservation } from '@/types/database'
import { formatCurrency, formatDate } from '@/lib/utils'
import { AvailabilityBadge, PaymentStatusBadge, ReservationStatusBadge } from '@/lib/statusBadges'
import { StatCard } from '@/components/ui/stat-card'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  ReservationBuilderDialog,
  type SelectedBookingItem,
} from '@/features/reservations/ReservationBuilderDialog'
import { PaymentProofDialog } from '@/features/payments/PaymentProofDialog'
import { PrintableReceiptDialog } from '@/features/payments/PrintableReceiptDialog'

const customerNav: NavItem[] = [
  { to: '/customer', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/customer/explore', label: 'Explore & Book', icon: Compass },
  { to: '/customer/reservations', label: 'My Reservations', icon: CalendarDays },
  { to: '/customer/support', label: 'Reviews & Support', icon: MessageSquare },
  { to: '/customer/profile', label: 'Profile', icon: UserCircle2 },
]

export default function CustomerPortal() {
  const { user, profile, refreshProfile } = useAuth()
  const navigate = useNavigate()
  const [catalog, setCatalog] = useState<ResortCatalog | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [inquiries, setInquiries] = useState<CustomerInquiry[]>([])
  const [loading, setLoading] = useState(true)

  const [bookingOpen, setBookingOpen] = useState(false)
  const [bookingInitialItem, setBookingInitialItem] = useState<SelectedBookingItem | null>(null)
  const [payTarget, setPayTarget] = useState<Reservation | null>(null)
  const [receiptTarget, setReceiptTarget] = useState<Reservation | null>(null)
  const [cancelTarget, setCancelTarget] = useState<Reservation | null>(null)
  const [cancelling, setCancelling] = useState(false)

  const loadAll = useCallback(async () => {
    if (!user) return
    try {
      const [cat, resList, payList, inqList] = await Promise.all([
        fetchResortCatalog(),
        fetchCustomerReservations(user.id),
        fetchCustomerPayments(user.id),
        fetchInquiries(user.id),
      ])
      setCatalog(cat)
      setReservations(resList)
      setPayments(payList)
      setInquiries(inqList)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load resort data')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  const openBookWith = (item?: SelectedBookingItem) => {
    setBookingInitialItem(item ?? null)
    setBookingOpen(true)
  }

  const handleConfirmCancel = async () => {
    if (!cancelTarget) return
    setCancelling(true)
    try {
      await updateReservationStatus(cancelTarget.id, 'cancelled', {
        note: 'Cancelled by customer',
      })
      toast.success(`Reservation ${cancelTarget.reservation_code} cancelled.`)
      setCancelTarget(null)
      await loadAll()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not cancel reservation')
    } finally {
      setCancelling(false)
    }
  }

  return (
    <DashboardLayout
      portalLabel="Guest Sanctuary"
      navItems={customerNav}
      profilePath="/customer/profile"
    >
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
              <CustomerOverview
                fullName={profile?.full_name || 'Valued Guest'}
                catalog={catalog}
                reservations={reservations}
                payments={payments}
                onQuickBook={() => openBookWith()}
                onPay={(r) => setPayTarget(r)}
                onExplore={() => navigate('/customer/explore')}
              />
            }
          />
          <Route
            path="explore"
            element={<CustomerExplore catalog={catalog} onReserveItem={openBookWith} />}
          />
          <Route
            path="reservations"
            element={
              <CustomerReservationsView
                reservations={reservations}
                payments={payments}
                onNewBooking={() => openBookWith()}
                onPay={(r) => setPayTarget(r)}
                onViewReceipt={(r) => setReceiptTarget(r)}
                onCancel={(r) => setCancelTarget(r)}
              />
            }
          />
          <Route
            path="support"
            element={
              <CustomerSupportView
                userId={user.id}
                defaultName={profile?.full_name || ''}
                defaultEmail={profile?.email || ''}
                reservations={reservations}
                reviews={catalog.reviews}
                inquiries={inquiries}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="profile"
            element={
              <CustomerProfileView
                userId={user.id}
                profile={profile}
                onSaved={refreshProfile}
              />
            }
          />
        </Routes>
      )}

      {catalog && user && (
        <>
          <ReservationBuilderDialog
            open={bookingOpen}
            onOpenChange={setBookingOpen}
            catalog={catalog}
            customerId={user.id}
            initialItem={bookingInitialItem}
            onCreated={async (created) => {
              await loadAll()
              setPayTarget(created)
            }}
          />

          <PaymentProofDialog
            open={Boolean(payTarget)}
            onOpenChange={(o) => !o && setPayTarget(null)}
            reservation={payTarget}
            paymentMethods={catalog.paymentMethods}
            userId={user.id}
            onSubmitted={loadAll}
          />

          <PrintableReceiptDialog
            open={Boolean(receiptTarget)}
            onOpenChange={(o) => !o && setReceiptTarget(null)}
            reservation={receiptTarget}
            settings={catalog.settings}
          />

          <ConfirmDialog
            open={Boolean(cancelTarget)}
            onOpenChange={(o) => !o && setCancelTarget(null)}
            title="Cancel Reservation"
            description={`Are you sure you want to cancel reservation ${cancelTarget?.reservation_code}? This releases your reserved dates.`}
            confirmLabel="Yes, Cancel Reservation"
            destructive
            loading={cancelling}
            onConfirm={handleConfirmCancel}
          />
        </>
      )}
    </DashboardLayout>
  )
}

function CustomerOverview({
  fullName,
  catalog,
  reservations,
  payments,
  onQuickBook,
  onPay,
  onExplore,
}: {
  fullName: string
  catalog: ResortCatalog
  reservations: Reservation[]
  payments: Payment[]
  onQuickBook: () => void
  onPay: (r: Reservation) => void
  onExplore: () => void
}) {
  const pending = reservations.filter((r) =>
    ['pending', 'awaiting_payment', 'payment_verification'].includes(r.status)
  )
  const confirmed = reservations.filter((r) => ['confirmed', 'checked_in'].includes(r.status))
  const totalVerifiedPaid = payments
    .filter((p) => p.status === 'paid')
    .reduce((sum, p) => sum + Number(p.amount), 0)

  return (
    <div className="space-y-6">
      {/* Welcome Hero */}
      <Card className="overflow-hidden border-white/70">
        <CardContent className="flex flex-col justify-between gap-4 p-6 md:flex-row md:items-center">
          <div className="space-y-2">
            <Badge variant="aqua">
              <Sparkles className="h-3.5 w-3.5" /> Welcome to {catalog.settings?.resort_name ?? 'Azure Cove'}
            </Badge>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Mabuhay, {fullName}!
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Manage your upcoming stays, browse private villas, pools, and event venues, or submit
              payment proofs seamlessly.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Button variant="outline" onClick={onExplore}>
              <Compass className="h-4 w-4" /> Browse Resort
            </Button>
            <Button onClick={onQuickBook}>
              <CalendarPlus className="h-4 w-4" /> Quick Reservation
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Announcements */}
      {catalog.announcements.length > 0 && (
        <div className="grid gap-3 md:grid-cols-2">
          {catalog.announcements.slice(0, 2).map((ann) => (
            <div key={ann.id} className="liquid-glass-subtle flex items-start gap-3 p-4">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <div>
                <p className="text-sm font-semibold">{ann.title}</p>
                <p className="text-xs text-muted-foreground">{ann.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Stat Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Confirmed Stays"
          value={confirmed.length}
          subtitle="Ready for check-in"
          icon={CalendarDays}
          tone="tropical"
        />
        <StatCard
          title="Pending Actions"
          value={pending.length}
          subtitle="Awaiting payment or review"
          icon={CreditCard}
          tone="sand"
        />
        <StatCard
          title="Total Bookings"
          value={reservations.length}
          subtitle="Active & past history"
          icon={BedDouble}
          tone="ocean"
        />
        <StatCard
          title="Verified Payments"
          value={formatCurrency(totalVerifiedPaid)}
          subtitle="Confirmed transactions"
          icon={ReceiptText}
          tone="aqua"
        />
      </div>

      {/* Upcoming & Pending Reservations */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent &amp; Pending Reservations</CardTitle>
            <CardDescription>Track status or upload payment receipts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {reservations.length === 0 ? (
              <EmptyState
                icon={CalendarDays}
                title="No reservations yet"
                description="Start by reserving an oceanfront villa, infinity pool pass, or event hall."
                action={
                  <Button size="sm" onClick={onQuickBook}>
                    Make Your First Reservation
                  </Button>
                }
              />
            ) : (
              reservations.slice(0, 4).map((res) => (
                <div
                  key={res.id}
                  className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold">{res.reservation_code}</span>
                      <ReservationStatusBadge status={res.status} />
                      <PaymentStatusBadge status={res.payment_status} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatDate(res.check_in_date)} → {formatDate(res.check_out_date)} •{' '}
                      {res.guest_count} guests
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold">{formatCurrency(res.total_amount)}</span>
                    {res.payment_status !== 'paid' &&
                      !['cancelled', 'rejected'].includes(res.status) && (
                        <Button size="sm" onClick={() => onPay(res)}>
                          Pay
                        </Button>
                      )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Featured Packages & Accommodations */}
        <Card>
          <CardHeader>
            <CardTitle>Featured Packages &amp; Suites</CardTitle>
            <CardDescription>Curated experiences ready to book</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {catalog.packages.slice(0, 2).map((pkg) => (
              <div
                key={pkg.id}
                className="liquid-glass-subtle flex items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{pkg.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {pkg.package_type} • {pkg.duration_label} • Up to {pkg.guest_capacity} guests
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-ocean-700 dark:text-sky-300">
                  {formatCurrency(pkg.price)}
                </span>
              </div>
            ))}
            {catalog.rooms.slice(0, 2).map((room) => (
              <div
                key={room.id}
                className="liquid-glass-subtle flex items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{room.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Capacity {room.capacity} • {room.amenities.slice(0, 3).join(', ')}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-ocean-700 dark:text-sky-300">
                  {formatCurrency(room.rate_per_night)}/night
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

function CustomerExplore({
  catalog,
  onReserveItem,
}: {
  catalog: ResortCatalog
  onReserveItem: (item: SelectedBookingItem) => void
}) {
  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  const filteredRooms = useMemo(() => {
    return catalog.rooms.filter((r) => {
      if (r.status === 'archived') return false
      const matchesQ =
        r.name.toLowerCase().includes(query.toLowerCase()) ||
        r.description.toLowerCase().includes(query.toLowerCase())
      const matchesCat = categoryFilter === 'all' || r.category_id === categoryFilter
      return matchesQ && matchesCat
    })
  }, [catalog.rooms, query, categoryFilter])

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Explore Azure Cove</h1>
          <p className="text-sm text-muted-foreground">
            Browse accommodations, swimming pools, facilities, event halls, and curated packages.
          </p>
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search rooms, pools, venues..."
            className="pl-10"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <Tabs defaultValue="rooms">
        <TabsList className="flex h-auto flex-wrap justify-start gap-1 rounded-2xl p-1.5">
          <TabsTrigger value="rooms">
            <BedDouble className="mr-1.5 h-3.5 w-3.5" /> Accommodations
          </TabsTrigger>
          <TabsTrigger value="pools">
            <Waves className="mr-1.5 h-3.5 w-3.5" /> Swimming Pools
          </TabsTrigger>
          <TabsTrigger value="facilities">
            <Sparkles className="mr-1.5 h-3.5 w-3.5" /> Facilities
          </TabsTrigger>
          <TabsTrigger value="venues">
            <PartyPopper className="mr-1.5 h-3.5 w-3.5" /> Event Halls
          </TabsTrigger>
          <TabsTrigger value="packages">
            <Package className="mr-1.5 h-3.5 w-3.5" /> Packages
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rooms" className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={categoryFilter === 'all' ? 'default' : 'outline'}
              onClick={() => setCategoryFilter('all')}
            >
              All Categories
            </Button>
            {catalog.categories.map((cat) => (
              <Button
                key={cat.id}
                size="sm"
                variant={categoryFilter === cat.id ? 'default' : 'outline'}
                onClick={() => setCategoryFilter(cat.id)}
              >
                {cat.name}
              </Button>
            ))}
          </div>

          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {filteredRooms.map((room) => (
              <Card key={room.id} className="flex flex-col justify-between">
                <div>
                  <div className="relative h-48 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                    {room.images[0] ? (
                      <img
                        src={room.images[0]}
                        alt={room.name}
                        className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-muted-foreground">
                        <BedDouble className="h-10 w-10" />
                      </div>
                    )}
                    <div className="absolute right-3 top-3">
                      <AvailabilityBadge status={room.status} />
                    </div>
                  </div>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-medium text-sky-600 dark:text-sky-300">
                          {room.room_categories?.name ?? 'Suite'}
                        </p>
                        <CardTitle className="text-base">{room.name}</CardTitle>
                      </div>
                      <span className="text-base font-bold">
                        {formatCurrency(room.rate_per_night)}
                        <span className="text-[11px] font-normal text-muted-foreground">/nt</span>
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3 pb-4">
                    <p className="line-clamp-2 text-xs text-muted-foreground">{room.description}</p>
                    <div className="flex flex-wrap gap-1.5">
                      <Badge variant="secondary">Up to {room.capacity} guests</Badge>
                      {room.amenities.slice(0, 3).map((a) => (
                        <Badge key={a} variant="secondary">
                          {a}
                        </Badge>
                      ))}
                    </div>
                  </CardContent>
                </div>
                <CardFooter>
                  <Button
                    className="w-full"
                    disabled={room.status !== 'available'}
                    onClick={() =>
                      onReserveItem({
                        item_type: 'room',
                        item_id: room.id,
                        name: room.name,
                        unit_price: room.rate_per_night,
                        quantity: 1,
                        is_nightly: true,
                      })
                    }
                  >
                    Reserve Accommodation
                  </Button>
                </CardFooter>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="pools">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {catalog.pools
              .filter((p) => p.name.toLowerCase().includes(query.toLowerCase()))
              .map((pool) => (
                <Card key={pool.id} className="flex flex-col justify-between">
                  <div>
                    <div className="relative h-48 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      {pool.images[0] && (
                        <img
                          src={pool.images[0]}
                          alt={pool.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute right-3 top-3">
                        <AvailabilityBadge status={pool.status} />
                      </div>
                    </div>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{pool.name}</CardTitle>
                      <CardDescription className="capitalize">
                        {pool.pool_type} pool • {pool.operating_hours}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pb-4">
                      <p className="text-xs text-muted-foreground">{pool.description}</p>
                      <div className="flex flex-wrap gap-2 text-xs font-semibold">
                        <Badge variant="aqua">Day Pass: {formatCurrency(pool.day_pass_rate)}</Badge>
                        <Badge variant="secondary">Capacity: {pool.capacity}</Badge>
                      </div>
                    </CardContent>
                  </div>
                  <CardFooter>
                    <Button
                      className="w-full"
                      disabled={pool.status !== 'available'}
                      onClick={() =>
                        onReserveItem({
                          item_type: 'pool',
                          item_id: pool.id,
                          name: pool.name,
                          unit_price: pool.day_pass_rate,
                          quantity: 1,
                        })
                      }
                    >
                      Book Pool Access
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
        </TabsContent>

        <TabsContent value="facilities">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {catalog.facilities
              .filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
              .map((fac) => (
                <Card key={fac.id} className="flex flex-col justify-between">
                  <div>
                    <div className="relative h-48 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      {fac.images[0] && (
                        <img
                          src={fac.images[0]}
                          alt={fac.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute right-3 top-3">
                        <AvailabilityBadge status={fac.status} />
                      </div>
                    </div>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{fac.name}</CardTitle>
                      <CardDescription>
                        {fac.category} • {fac.operating_hours}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pb-4">
                      <p className="text-xs text-muted-foreground">{fac.description}</p>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="aqua">
                          {formatCurrency(fac.rate)} ({fac.rate_unit.replace('_', ' ')})
                        </Badge>
                        <Badge variant="secondary">Capacity: {fac.capacity}</Badge>
                      </div>
                    </CardContent>
                  </div>
                  <CardFooter>
                    <Button
                      className="w-full"
                      disabled={fac.status !== 'available'}
                      onClick={() =>
                        onReserveItem({
                          item_type: 'facility',
                          item_id: fac.id,
                          name: fac.name,
                          unit_price: fac.rate,
                          quantity: 1,
                        })
                      }
                    >
                      Reserve Facility
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
        </TabsContent>

        <TabsContent value="venues">
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {catalog.venues
              .filter((v) => v.name.toLowerCase().includes(query.toLowerCase()))
              .map((venue) => (
                <Card key={venue.id} className="flex flex-col justify-between">
                  <div>
                    <div className="relative h-48 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      {venue.images[0] && (
                        <img
                          src={venue.images[0]}
                          alt={venue.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute right-3 top-3">
                        <AvailabilityBadge status={venue.status} />
                      </div>
                    </div>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-base">{venue.name}</CardTitle>
                      <CardDescription>Up to {venue.max_capacity} guests</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pb-4">
                      <p className="text-xs text-muted-foreground">{venue.description}</p>
                      <div className="flex flex-wrap gap-1.5">
                        <Badge variant="aqua">{formatCurrency(venue.base_rate)}</Badge>
                        {venue.available_event_types.slice(0, 3).map((ev) => (
                          <Badge key={ev} variant="secondary">
                            {ev}
                          </Badge>
                        ))}
                      </div>
                    </CardContent>
                  </div>
                  <CardFooter>
                    <Button
                      className="w-full"
                      disabled={venue.status !== 'available'}
                      onClick={() =>
                        onReserveItem({
                          item_type: 'venue',
                          item_id: venue.id,
                          name: venue.name,
                          unit_price: venue.base_rate,
                          quantity: 1,
                        })
                      }
                    >
                      Book Event Venue
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
        </TabsContent>

        <TabsContent value="packages">
          <div className="grid gap-5 md:grid-cols-2">
            {catalog.packages
              .filter((p) => p.is_available && p.name.toLowerCase().includes(query.toLowerCase()))
              .map((pkg) => (
                <Card key={pkg.id} className="flex flex-col justify-between">
                  <div>
                    <div className="relative h-52 w-full overflow-hidden bg-slate-200 dark:bg-slate-800">
                      {pkg.images[0] && (
                        <img
                          src={pkg.images[0]}
                          alt={pkg.name}
                          className="h-full w-full object-cover"
                        />
                      )}
                      <div className="absolute left-3 top-3">
                        <Badge variant="aqua">{pkg.package_type}</Badge>
                      </div>
                    </div>
                    <CardHeader className="pb-2">
                      <div className="flex items-start justify-between gap-2">
                        <CardTitle className="text-base">{pkg.name}</CardTitle>
                        <span className="text-lg font-bold">{formatCurrency(pkg.price)}</span>
                      </div>
                      <CardDescription>
                        {pkg.duration_label} • Up to {pkg.guest_capacity} guests
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 pb-4">
                      <p className="text-xs text-muted-foreground">{pkg.description}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {pkg.included_services.map((s) => (
                          <Badge key={s} variant="secondary">
                            {s}
                          </Badge>
                        ))}
                      </div>
                    </CardContent>
                  </div>
                  <CardFooter>
                    <Button
                      className="w-full"
                      onClick={() =>
                        onReserveItem({
                          item_type: 'package',
                          item_id: pkg.id,
                          name: pkg.name,
                          unit_price: pkg.price,
                          quantity: 1,
                        })
                      }
                    >
                      Book Package
                    </Button>
                  </CardFooter>
                </Card>
              ))}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}

function CustomerReservationsView({
  reservations,
  payments,
  onNewBooking,
  onPay,
  onViewReceipt,
  onCancel,
}: {
  reservations: Reservation[]
  payments: Payment[]
  onNewBooking: () => void
  onPay: (r: Reservation) => void
  onViewReceipt: (r: Reservation) => void
  onCancel: (r: Reservation) => void
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Reservations &amp; Payments</h1>
          <p className="text-sm text-muted-foreground">
            Track real-time reservation statuses, submit payment proofs, and print receipts.
          </p>
        </div>
        <Button onClick={onNewBooking}>
          <CalendarPlus className="h-4 w-4" /> New Reservation
        </Button>
      </div>

      {reservations.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No Reservations Found"
          description="Create a reservation to see your booking summary and payment schedule here."
          action={<Button onClick={onNewBooking}>Create Reservation</Button>}
        />
      ) : (
        <div className="space-y-4">
          {reservations.map((res) => {
            const canCancel = !['checked_in', 'checked_out', 'completed', 'cancelled', 'rejected'].includes(
              res.status
            )
            const canPay =
              res.payment_status !== 'paid' && !['cancelled', 'rejected'].includes(res.status)
            return (
              <Card key={res.id}>
                <CardContent className="flex flex-col justify-between gap-4 p-5 lg:flex-row lg:items-center">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold">{res.reservation_code}</span>
                      <ReservationStatusBadge status={res.status} />
                      <PaymentStatusBadge status={res.payment_status} />
                      <Badge variant="secondary" className="capitalize">
                        {res.reservation_type}
                      </Badge>
                    </div>
                    <p className="text-sm font-medium">
                      {(res.reservation_items ?? []).map((i) => i.item_name).join(' • ') ||
                        'Resort Booking'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Dates: {formatDate(res.check_in_date)} → {formatDate(res.check_out_date)} •{' '}
                      {res.guest_count} guests
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="text-left lg:text-right">
                      <p className="text-base font-bold">{formatCurrency(res.total_amount)}</p>
                      <p className="text-xs text-muted-foreground">
                        Paid: {formatCurrency(res.amount_paid)}
                      </p>
                    </div>
                    <Button size="sm" variant="outline" onClick={() => onViewReceipt(res)}>
                      <ReceiptText className="h-4 w-4" /> Receipt
                    </Button>
                    {canPay && (
                      <Button size="sm" onClick={() => onPay(res)}>
                        <CreditCard className="h-4 w-4" /> Submit Payment
                      </Button>
                    )}
                    {canCancel && (
                      <Button size="sm" variant="destructive" onClick={() => onCancel(res)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Payment History */}
      <Card>
        <CardHeader>
          <CardTitle>Payment Submission History</CardTitle>
          <CardDescription>All submitted receipts and verification outcomes</CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments submitted yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border/60 text-xs uppercase text-muted-foreground">
                    <th className="py-2.5 pr-4">Reservation</th>
                    <th className="py-2.5 pr-4">Method</th>
                    <th className="py-2.5 pr-4">Reference</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => (
                    <tr key={p.id} className="border-b border-border/40 last:border-0">
                      <td className="py-3 pr-4 font-mono text-xs font-semibold">
                        {p.reservations?.reservation_code ?? '—'}
                      </td>
                      <td className="py-3 pr-4">{p.payment_method_name}</td>
                      <td className="py-3 pr-4 text-xs">{p.reference_number || '—'}</td>
                      <td className="py-3 pr-4 font-semibold">{formatCurrency(p.amount)}</td>
                      <td className="py-3 pr-4">
                        <PaymentStatusBadge status={p.status} />
                      </td>
                      <td className="py-3 text-xs text-muted-foreground">
                        {formatDate(p.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function CustomerSupportView({
  userId,
  defaultName,
  defaultEmail,
  reservations,
  reviews,
  inquiries,
  onRefresh,
}: {
  userId: string
  defaultName: string
  defaultEmail: string
  reservations: Reservation[]
  reviews: ResortCatalog['reviews']
  inquiries: CustomerInquiry[]
  onRefresh: () => Promise<void>
}) {
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sendingInq, setSendingInq] = useState(false)

  const [rating, setRating] = useState(5)
  const [reviewTitle, setReviewTitle] = useState('')
  const [reviewComment, setReviewComment] = useState('')
  const [sendingRev, setSendingRev] = useState(false)

  const handleInquiry = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!subject.trim() || !message.trim()) {
      toast.error('Please enter both subject and message.')
      return
    }
    setSendingInq(true)
    try {
      const { error } = await supabase.from('customer_inquiries').insert({
        customer_id: userId,
        sender_name: defaultName || 'Guest',
        sender_email: defaultEmail,
        subject: subject.trim(),
        message: message.trim(),
      })
      if (error) throw error
      toast.success('Message sent to resort concierge staff!')
      setSubject('')
      setMessage('')
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send inquiry')
    } finally {
      setSendingInq(false)
    }
  }

  const handleReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reviewTitle.trim() || !reviewComment.trim()) {
      toast.error('Please enter a review title and feedback.')
      return
    }
    setSendingRev(true)
    try {
      const { error } = await supabase.from('customer_reviews').insert({
        customer_id: userId,
        reservation_id: reservations[0]?.id ?? null,
        rating,
        title: reviewTitle.trim(),
        comment: reviewComment.trim(),
      })
      if (error) throw error
      toast.success('Thank you for sharing your resort feedback!')
      setReviewTitle('')
      setReviewComment('')
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to submit review')
    } finally {
      setSendingRev(false)
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Contact Resort Staff</CardTitle>
          <CardDescription>Send inquiries about bookings, transfers, or special arrangements</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleInquiry} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Subject</Label>
              <Input
                placeholder="Airport transfer request, room inquiry..."
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Message</Label>
              <Textarea
                placeholder="Write your question for our concierge team..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={sendingInq}>
              {sendingInq ? 'Sending...' : 'Send Inquiry'}
            </Button>
          </form>

          <div className="space-y-2.5 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Your Recent Inquiries
            </p>
            {inquiries.length === 0 ? (
              <p className="text-xs text-muted-foreground">No inquiries submitted yet.</p>
            ) : (
              inquiries.map((inq) => (
                <div key={inq.id} className="liquid-glass-subtle space-y-1.5 p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{inq.subject}</span>
                    <Badge variant={inq.status === 'resolved' ? 'success' : 'warning'}>
                      {inq.status}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground">{inq.message}</p>
                  {inq.staff_reply && (
                    <div className="mt-2 rounded-xl bg-sky-500/10 p-2.5">
                      <p className="font-semibold text-sky-700 dark:text-sky-300">Staff Reply:</p>
                      <p>{inq.staff_reply}</p>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Reviews &amp; Guest Feedback</CardTitle>
          <CardDescription>Share your experience at Azure Cove Resort</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleReview} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Rating</Label>
              <div className="flex gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className="rounded-lg p-1"
                  >
                    <Star
                      className={`h-5 w-5 ${
                        star <= rating ? 'fill-amber-400 text-amber-400' : 'text-slate-400'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Title</Label>
              <Input
                placeholder="Unforgettable sunset villa stay!"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Your Feedback</Label>
              <Textarea
                placeholder="Tell us what you loved..."
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
              />
            </div>
            <Button type="submit" variant="tropical" disabled={sendingRev}>
              {sendingRev ? 'Submitting...' : 'Submit Review'}
            </Button>
          </form>

          <div className="space-y-2.5 pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recent Guest Reviews
            </p>
            {reviews.slice(0, 4).map((rev) => (
              <div key={rev.id} className="liquid-glass-subtle space-y-1 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{rev.title}</span>
                  <span className="font-semibold text-amber-500">{'★'.repeat(rev.rating)}</span>
                </div>
                <p className="text-muted-foreground">{rev.comment}</p>
                <p className="text-[11px] opacity-75">
                  — {rev.profiles?.full_name || 'Verified Guest'}
                </p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function CustomerProfileView({
  userId,
  profile,
  onSaved,
}: {
  userId: string
  profile: ReturnType<typeof useAuth>['profile']
  onSaved: () => Promise<void>
}) {
  const { theme, setTheme } = useTheme()
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [address, setAddress] = useState(profile?.address ?? '')
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          address: address.trim() || null,
          theme_preference: theme,
        })
        .eq('id', userId)
      if (error) throw error
      toast.success('Profile updated successfully.')
      await onSaved()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to save profile')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>Personal Profile &amp; Preferences</CardTitle>
        <CardDescription>
          Manage your contact details and save your preferred Liquid Glass theme.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Full Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Email Address</Label>
              <Input value={profile?.email ?? ''} disabled />
            </div>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Phone Number</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Appearance Preference</Label>
              <div className="flex gap-2">
                {(['light', 'dark', 'system'] as ThemePreference[]).map((pref) => (
                  <Button
                    key={pref}
                    type="button"
                    size="sm"
                    variant={theme === pref ? 'default' : 'outline'}
                    onClick={() => setTheme(pref)}
                    className="capitalize"
                  >
                    {pref}
                  </Button>
                ))}
              </div>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Address</Label>
            <Textarea value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <Button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
