import { useCallback, useEffect, useState } from 'react'
import { Route, Routes } from 'react-router-dom'
import { toast } from 'sonner'
import {
  BarChart3,
  Building2,
  CalendarCheck2,
  CreditCard,
  Settings,
  Users,
} from 'lucide-react'
import { DashboardLayout, type NavItem } from '@/layouts/DashboardLayout'
import { useAuth } from '@/features/authentication/AuthContext'
import {
  fetchActivityLogs,
  fetchAllPayments,
  fetchAllReservations,
  fetchResortCatalog,
  getReceiptSignedUrl,
  updateReservationStatus,
  verifyPayment,
  type ResortCatalog,
} from '@/services/resortService'
import { supabase } from '@/lib/supabase'
import type {
  ActivityLog,
  Payment,
  Profile,
  Reservation,
  StaffPermission,
  StaffProfile,
  UserRoleRow,
} from '@/types/database'
import { formatCurrency, formatDate } from '@/lib/utils'
import { PaymentStatusBadge, ReservationStatusBadge } from '@/lib/statusBadges'
import { Skeleton } from '@/components/ui/skeleton'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { OwnerAnalyticsView } from '@/features/owner/OwnerAnalyticsView'
import { OwnerCatalogManager } from '@/features/owner/OwnerCatalogManager'
import {
  OwnerStaffAndUsersManager,
  type StaffMemberRow,
} from '@/features/owner/OwnerStaffAndUsersManager'
import { OwnerSettingsAndLogs } from '@/features/owner/OwnerSettingsAndLogs'

const ownerNav: NavItem[] = [
  { to: '/owner', label: 'Analytics & BI', icon: BarChart3, end: true },
  { to: '/owner/reservations', label: 'Reservations & Pay', icon: CalendarCheck2 },
  { to: '/owner/catalog', label: 'Resort Inventory', icon: Building2 },
  { to: '/owner/staff', label: 'Staff & Customers', icon: Users },
  { to: '/owner/settings', label: 'Settings & Logs', icon: Settings },
]

export default function OwnerPortal() {
  const { user } = useAuth()
  const [catalog, setCatalog] = useState<ResortCatalog | null>(null)
  const [reservations, setReservations] = useState<Reservation[]>([])
  const [payments, setPayments] = useState<Payment[]>([])
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([])
  const [staffMembers, setStaffMembers] = useState<StaffMemberRow[]>([])
  const [customers, setCustomers] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)

  const loadAll = useCallback(async () => {
    try {
      const [cat, resList, payList, logs, profilesRes, rolesRes, staffRes, permsRes] =
        await Promise.all([
          fetchResortCatalog(),
          fetchAllReservations(),
          fetchAllPayments(),
          fetchActivityLogs(80),
          supabase.from('profiles').select('*').order('created_at', { ascending: false }),
          supabase.from('user_roles').select('*'),
          supabase.from('staff_profiles').select('*'),
          supabase.from('staff_permissions').select('*'),
        ])

      setCatalog(cat)
      setReservations(resList)
      setPayments(payList)
      setActivityLogs(logs)

      const allProfiles = (profilesRes.data as Profile[]) ?? []
      const allRoles = (rolesRes.data as UserRoleRow[]) ?? []
      const allStaff = (staffRes.data as StaffProfile[]) ?? []
      const allPerms = (permsRes.data as StaffPermission[]) ?? []

      const roleMap = new Map(allRoles.map((r) => [r.user_id, r.role]))
      const staffMap = new Map(allStaff.map((s) => [s.user_id, s]))
      const permMap = new Map(allPerms.map((p) => [p.staff_user_id, p]))

      setStaffMembers(
        allProfiles
          .filter((p) => roleMap.get(p.id) === 'staff')
          .map((p) => ({
            profile: p,
            staffProfile: staffMap.get(p.id) ?? null,
            permissions: permMap.get(p.id) ?? null,
          }))
      )

      setCustomers(allProfiles.filter((p) => roleMap.get(p.id) === 'customer'))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load owner portal')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  return (
    <DashboardLayout portalLabel="Owner Command Center" navItems={ownerNav}>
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
              <OwnerAnalyticsView
                catalog={catalog}
                reservations={reservations}
                payments={payments}
                customerCount={customers.length}
                staffCount={staffMembers.filter((s) => s.profile.is_active).length}
                activityLogs={activityLogs}
              />
            }
          />
          <Route
            path="reservations"
            element={
              <OwnerReservationsAndPayments
                reservations={reservations}
                payments={payments}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="catalog"
            element={<OwnerCatalogManager catalog={catalog} onRefresh={loadAll} />}
          />
          <Route
            path="staff"
            element={
              <OwnerStaffAndUsersManager
                staffMembers={staffMembers}
                customers={customers}
                onRefresh={loadAll}
              />
            }
          />
          <Route
            path="settings"
            element={
              <OwnerSettingsAndLogs
                userId={user.id}
                catalog={catalog}
                activityLogs={activityLogs}
                onRefresh={loadAll}
              />
            }
          />
        </Routes>
      )}
    </DashboardLayout>
  )
}

function OwnerReservationsAndPayments({
  reservations,
  payments,
  onRefresh,
}: {
  reservations: Reservation[]
  payments: Payment[]
  onRefresh: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)

  const handleConfirm = async (id: string, status: 'confirmed' | 'rejected') => {
    setBusy(true)
    try {
      await updateReservationStatus(id, status, { note: `Updated by Business Owner` })
      toast.success(`Reservation ${status}.`)
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status')
    } finally {
      setBusy(false)
    }
  }

  const handleVerifyPayment = async (paymentId: string, approved: boolean) => {
    setBusy(true)
    try {
      await verifyPayment(
        paymentId,
        approved,
        approved ? undefined : 'Rejected during owner audit'
      )
      toast.success(approved ? 'Payment verified.' : 'Payment rejected.')
      await onRefresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Payment update failed')
    } finally {
      setBusy(false)
    }
  }

  const openReceipt = async (path: string) => {
    const url = await getReceiptSignedUrl(path)
    if (url) window.open(url, '_blank', 'noopener,noreferrer')
    else toast.error('Receipt unavailable')
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CreditCard className="h-5 w-5 text-sky-500" /> All Payment Submissions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {payments.map((p) => (
            <div
              key={p.id}
              className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">
                    {p.reservations?.reservation_code || '—'}
                  </span>
                  <PaymentStatusBadge status={p.status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {p.profiles?.full_name || 'Guest'} • {p.payment_method_name} • Ref:{' '}
                  {p.reference_number || '—'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{formatCurrency(p.amount)}</span>
                {(p.payment_receipts ?? []).map((r) => (
                  <Button
                    key={r.id}
                    size="sm"
                    variant="outline"
                    onClick={() => openReceipt(r.file_path)}
                  >
                    Receipt
                  </Button>
                ))}
                {p.status === 'awaiting_verification' && (
                  <>
                    <Button
                      size="sm"
                      variant="tropical"
                      disabled={busy}
                      onClick={() => handleVerifyPayment(p.id, true)}
                    >
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => handleVerifyPayment(p.id, false)}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>All Resort Reservations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {reservations.map((r) => (
            <div
              key={r.id}
              className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold">{r.reservation_code}</span>
                  <ReservationStatusBadge status={r.status} />
                  <PaymentStatusBadge status={r.payment_status} />
                </div>
                <p className="text-xs text-muted-foreground">
                  {r.profiles?.full_name || 'Guest'} • {formatDate(r.check_in_date)} →{' '}
                  {formatDate(r.check_out_date)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-bold">{formatCurrency(r.total_amount)}</span>
                {['pending', 'awaiting_payment', 'payment_verification'].includes(r.status) && (
                  <>
                    <Button
                      size="sm"
                      variant="tropical"
                      disabled={busy}
                      onClick={() => handleConfirm(r.id, 'confirmed')}
                    >
                      Confirm
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() => handleConfirm(r.id, 'rejected')}
                    >
                      Reject
                    </Button>
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
