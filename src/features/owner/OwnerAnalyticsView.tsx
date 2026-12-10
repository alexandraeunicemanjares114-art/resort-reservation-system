import { useMemo, useState } from 'react'
import { format, isSameDay, isSameMonth, isSameWeek, isSameYear, parseISO } from 'date-fns'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  BedDouble,
  CalendarCheck2,
  CircleDollarSign,
  Download,
  FileSpreadsheet,
  TrendingUp,
  Users,
} from 'lucide-react'
import type {
  ActivityLog,
  Payment,
  Reservation,
} from '@/types/database'
import type { ResortCatalog } from '@/services/resortService'
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils'
import { StatCard } from '@/components/ui/stat-card'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PaymentStatusBadge, ReservationStatusBadge } from '@/lib/statusBadges'
import { exportPrintablePdfReport, exportToCsv } from '@/features/reports/exportUtils'

interface OwnerAnalyticsViewProps {
  catalog: ResortCatalog
  reservations: Reservation[]
  payments: Payment[]
  customerCount: number
  staffCount: number
  activityLogs: ActivityLog[]
}

export function OwnerAnalyticsView({
  catalog,
  reservations,
  payments,
  customerCount,
  staffCount,
  activityLogs,
}: OwnerAnalyticsViewProps) {
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [search, setSearch] = useState('')

  const filteredReservations = useMemo(() => {
    return reservations.filter((r) => {
      if (dateFrom && r.check_in_date < dateFrom) return false
      if (dateTo && r.check_in_date > dateTo) return false
      if (search) {
        const q = search.toLowerCase()
        return (
          r.reservation_code.toLowerCase().includes(q) ||
          (r.profiles?.full_name ?? '').toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [reservations, dateFrom, dateTo, search])

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const created = p.created_at.slice(0, 10)
      if (dateFrom && created < dateFrom) return false
      if (dateTo && created > dateTo) return false
      return true
    })
  }, [payments, dateFrom, dateTo])

  const now = new Date()
  const verifiedPayments = filteredPayments.filter((p) => p.status === 'paid')

  const revenueStats = useMemo(() => {
    let total = 0
    let daily = 0
    let weekly = 0
    let monthly = 0
    let annual = 0

    for (const p of verifiedPayments) {
      const amt = Number(p.amount)
      const dt = parseISO(p.created_at)
      total += amt
      if (isSameDay(dt, now)) daily += amt
      if (isSameWeek(dt, now)) weekly += amt
      if (isSameMonth(dt, now)) monthly += amt
      if (isSameYear(dt, now)) annual += amt
    }

    const pendingAmount = filteredPayments
      .filter((p) => p.status === 'awaiting_verification')
      .reduce((s, p) => s + Number(p.amount), 0)

    const refundedAmount = filteredPayments
      .filter((p) => p.status === 'refunded')
      .reduce((s, p) => s + Number(p.amount), 0)

    return { total, daily, weekly, monthly, annual, pendingAmount, refundedAmount }
  }, [verifiedPayments, filteredPayments])

  const confirmedCount = filteredReservations.filter((r) =>
    ['confirmed', 'checked_in', 'checked_out', 'completed'].includes(r.status)
  ).length
  const cancelledCount = filteredReservations.filter((r) => r.status === 'cancelled').length

  const totalActiveRooms = Math.max(
    catalog.rooms.filter((r) => r.status !== 'archived').length,
    1
  )
  const occupiedRooms = catalog.rooms.filter((r) => r.status === 'occupied').length
  const roomOccupancyRate = Math.round((occupiedRooms / totalActiveRooms) * 100)

  const totalFacilities = Math.max(
    catalog.facilities.length + catalog.pools.length + catalog.venues.length,
    1
  )
  const bookedFacilityItems = new Set(
    filteredReservations
      .filter((r) => ['confirmed', 'checked_in'].includes(r.status))
      .flatMap((r) =>
        (r.reservation_items ?? [])
          .filter((i) => ['pool', 'facility', 'venue'].includes(i.item_type))
          .map((i) => i.item_id)
      )
  ).size
  const facilityUtilizationRate = Math.round((bookedFacilityItems / totalFacilities) * 100)

  const monthlyChartData = useMemo(() => {
    const map = new Map<string, { month: string; revenue: number; bookings: number }>()
    for (const r of filteredReservations) {
      const key = format(parseISO(r.created_at), 'yyyy-MM')
      const entry = map.get(key) ?? {
        month: format(parseISO(r.created_at), 'MMM yyyy'),
        revenue: 0,
        bookings: 0,
      }
      entry.bookings += 1
      map.set(key, entry)
    }
    for (const p of verifiedPayments) {
      const key = format(parseISO(p.created_at), 'yyyy-MM')
      const entry = map.get(key) ?? {
        month: format(parseISO(p.created_at), 'MMM yyyy'),
        revenue: 0,
        bookings: 0,
      }
      entry.revenue += Number(p.amount)
      map.set(key, entry)
    }
    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v)
  }, [filteredReservations, verifiedPayments])

  const popularity = useMemo(() => {
    const roomCounts = new Map<string, number>()
    const facCounts = new Map<string, number>()
    for (const r of filteredReservations) {
      if (r.status === 'cancelled' || r.status === 'rejected') continue
      for (const it of r.reservation_items ?? []) {
        if (it.item_type === 'room') {
          roomCounts.set(it.item_name, (roomCounts.get(it.item_name) ?? 0) + 1)
        } else if (['pool', 'facility', 'venue'].includes(it.item_type)) {
          facCounts.set(it.item_name, (facCounts.get(it.item_name) ?? 0) + 1)
        }
      }
    }
    return {
      topRooms: Array.from(roomCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
      topFacilities: Array.from(facCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
  }, [filteredReservations])

  const handleExportCsv = () => {
    exportToCsv(
      `azure-cove-report-${format(new Date(), 'yyyy-MM-dd')}.csv`,
      ['Reservation Code', 'Guest', 'Check-In', 'Check-Out', 'Status', 'Payment Status', 'Total', 'Paid'],
      filteredReservations.map((r) => [
        r.reservation_code,
        r.profiles?.full_name || r.profiles?.email || 'Guest',
        r.check_in_date,
        r.check_out_date,
        r.status,
        r.payment_status,
        r.total_amount,
        r.amount_paid,
      ])
    )
  }

  const handleExportPdf = () => {
    exportPrintablePdfReport(
      'Executive Financial & Reservation Report',
      [
        { label: 'Total Revenue', value: formatCurrency(revenueStats.total) },
        { label: 'Monthly Revenue', value: formatCurrency(revenueStats.monthly) },
        { label: 'Total Reservations', value: String(filteredReservations.length) },
        { label: 'Occupancy Rate', value: `${roomOccupancyRate}%` },
      ],
      ['Code', 'Guest', 'Dates', 'Status', 'Total', 'Paid'],
      filteredReservations.map((r) => [
        r.reservation_code,
        r.profiles?.full_name || 'Guest',
        `${r.check_in_date} to ${r.check_out_date}`,
        r.status,
        formatCurrency(r.total_amount),
        formatCurrency(r.amount_paid),
      ])
    )
  }

  return (
    <div className="space-y-6">
      {/* Filters & Exports */}
      <Card>
        <CardContent className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1">
              <Label className="text-xs">From Date</Label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">To Date</Label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">Search Guest / Code</Label>
              <Input
                placeholder="Filter reservations..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv}>
              <FileSpreadsheet className="h-4 w-4" /> Export CSV
            </Button>
            <Button size="sm" onClick={handleExportPdf}>
              <Download className="h-4 w-4" /> Export PDF Report
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Total Revenue"
          value={formatCurrency(revenueStats.total)}
          subtitle={`Pending: ${formatCurrency(revenueStats.pendingAmount)}`}
          icon={CircleDollarSign}
          tone="tropical"
        />
        <StatCard
          title="Reservations"
          value={filteredReservations.length}
          subtitle={`${confirmedCount} confirmed • ${cancelledCount} cancelled`}
          icon={CalendarCheck2}
          tone="ocean"
        />
        <StatCard
          title="Accounts"
          value={`${customerCount} Guests`}
          subtitle={`${staffCount} active staff`}
          icon={Users}
          tone="aqua"
        />
        <StatCard
          title="Utilization"
          value={`${roomOccupancyRate}% Rooms`}
          subtitle={`${facilityUtilizationRate}% facilities active`}
          icon={BedDouble}
          tone="sand"
        />
      </div>

      {/* Revenue Breakdown Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: 'Daily Revenue', val: revenueStats.daily },
          { label: 'Weekly Revenue', val: revenueStats.weekly },
          { label: 'Monthly Revenue', val: revenueStats.monthly },
          { label: 'Annual Revenue', val: revenueStats.annual },
        ].map((item) => (
          <div key={item.label} className="liquid-glass-subtle p-4">
            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
            <p className="mt-1 text-xl font-bold">{formatCurrency(item.val)}</p>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" /> Monthly Revenue Trend
            </CardTitle>
            <CardDescription>Verified payments collected by month</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {monthlyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No verified revenue records in selected window yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyChartData}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0284c7" stopOpacity={0.45} />
                      <stop offset="95%" stopColor="#0284c7" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis fontSize={12} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0284c7"
                    strokeWidth={2.5}
                    fill="url(#revGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarCheck2 className="h-4 w-4 text-sky-500" /> Reservation Volume Trends
            </CardTitle>
            <CardDescription>Bookings submitted per month</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {monthlyChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                No reservation volume records in selected window yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyChartData}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="month" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Bar dataKey="bookings" fill="#10b981" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Popular Items & Recent Transactions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Popular Accommodations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {popularity.topRooms.length === 0 ? (
              <p className="text-xs text-muted-foreground">No room bookings recorded yet.</p>
            ) : (
              popularity.topRooms.map(([name, count]) => (
                <div key={name} className="liquid-glass-subtle flex justify-between p-3 text-xs">
                  <span className="font-medium">{name}</span>
                  <span className="font-bold">{count} bookings</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Popular Facilities &amp; Pools</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {popularity.topFacilities.length === 0 ? (
              <p className="text-xs text-muted-foreground">No facility bookings recorded yet.</p>
            ) : (
              popularity.topFacilities.map(([name, count]) => (
                <div key={name} className="liquid-glass-subtle flex justify-between p-3 text-xs">
                  <span className="font-medium">{name}</span>
                  <span className="font-bold">{count} bookings</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-sky-500" /> Recent System Activity
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {activityLogs.slice(0, 5).map((log) => (
              <div key={log.id} className="liquid-glass-subtle p-3 text-xs">
                <p className="font-semibold">{log.action.replace(/_/g, ' ')}</p>
                <p className="text-muted-foreground">
                  {log.profiles?.full_name || log.actor_role || 'System'} •{' '}
                  {formatDateTime(log.created_at)}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* Transactions & Reservations Table */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Financial Transactions &amp; Reservations</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 text-xs uppercase text-muted-foreground">
                <th className="py-2.5 pr-4">Code</th>
                <th className="py-2.5 pr-4">Customer</th>
                <th className="py-2.5 pr-4">Stay Dates</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4">Payment</th>
                <th className="py-2.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredReservations.slice(0, 12).map((r) => (
                <tr key={r.id} className="border-b border-border/40 last:border-0">
                  <td className="py-2.5 pr-4 font-mono text-xs font-bold">{r.reservation_code}</td>
                  <td className="py-2.5 pr-4">{r.profiles?.full_name || 'Guest'}</td>
                  <td className="py-2.5 pr-4 text-xs">
                    {formatDate(r.check_in_date)} → {formatDate(r.check_out_date)}
                  </td>
                  <td className="py-2.5 pr-4">
                    <ReservationStatusBadge status={r.status} />
                  </td>
                  <td className="py-2.5 pr-4">
                    <PaymentStatusBadge status={r.payment_status} />
                  </td>
                  <td className="py-2.5 text-right font-semibold">
                    {formatCurrency(r.total_amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  )
}
