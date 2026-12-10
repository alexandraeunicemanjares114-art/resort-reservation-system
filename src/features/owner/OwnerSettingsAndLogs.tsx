import { useState } from 'react'
import { toast } from 'sonner'
import { Activity, CreditCard, Megaphone, Settings, Star } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { ResortCatalog } from '@/services/resortService'
import type { ActivityLog } from '@/types/database'
import { formatDateTime } from '@/lib/utils'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function OwnerSettingsAndLogs({
  userId,
  catalog,
  activityLogs,
  onRefresh,
}: {
  userId: string
  catalog: ResortCatalog
  activityLogs: ActivityLog[]
  onRefresh: () => Promise<void>
}) {
  const s = catalog.settings
  const [resortName, setResortName] = useState(s?.resort_name ?? 'Azure Cove Resort & Sanctuary')
  const [contactEmail, setContactEmail] = useState(s?.contact_email ?? '')
  const [contactPhone, setContactPhone] = useState(s?.contact_phone ?? '')
  const [address, setAddress] = useState(s?.address ?? '')
  const [dpPct, setDpPct] = useState(String(s?.down_payment_percentage ?? 30))
  const [taxPct, setTaxPct] = useState(String(s?.tax_percentage ?? 12))
  const [cancelHours, setCancelHours] = useState(String(s?.cancellation_hours_notice ?? 24))
  const [savingSettings, setSavingSettings] = useState(false)

  const [pmName, setPmName] = useState('')
  const [pmCode, setPmCode] = useState('')
  const [pmAccName, setPmAccName] = useState('')
  const [pmAccNum, setPmAccNum] = useState('')
  const [pmInst, setPmInst] = useState('')

  const [annTitle, setAnnTitle] = useState('')
  const [annContent, setAnnContent] = useState('')
  const [annAudience, setAnnAudience] = useState<'all' | 'customers' | 'staff'>('all')

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!s) return
    setSavingSettings(true)
    const { error } = await supabase
      .from('resort_settings')
      .update({
        resort_name: resortName.trim(),
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        address: address.trim(),
        down_payment_percentage: Number(dpPct) || 30,
        tax_percentage: Number(taxPct) || 12,
        cancellation_hours_notice: Number(cancelHours) || 24,
      })
      .eq('id', s.id)
    setSavingSettings(false)
    if (error) toast.error(error.message)
    else {
      toast.success('Resort settings & reservation policies saved.')
      await onRefresh()
    }
  }

  const handleAddPaymentMethod = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!pmName.trim() || !pmCode.trim()) return
    const { error } = await supabase.from('payment_methods').insert({
      name: pmName.trim(),
      code: pmCode.trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
      account_name: pmAccName.trim() || null,
      account_number: pmAccNum.trim() || null,
      instructions: pmInst.trim(),
      is_active: true,
    })
    if (error) toast.error(error.message)
    else {
      toast.success('Payment method added.')
      setPmName('')
      setPmCode('')
      setPmAccName('')
      setPmAccNum('')
      setPmInst('')
      await onRefresh()
    }
  }

  const togglePaymentMethod = async (id: string, isActive: boolean) => {
    const { error } = await supabase
      .from('payment_methods')
      .update({ is_active: isActive })
      .eq('id', id)
    if (error) toast.error(error.message)
    else await onRefresh()
  }

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!annTitle.trim() || !annContent.trim()) return
    const { error } = await supabase.from('announcements').insert({
      title: annTitle.trim(),
      content: annContent.trim(),
      audience: annAudience,
      created_by: userId,
    })
    if (error) toast.error(error.message)
    else {
      toast.success('Announcement published.')
      setAnnTitle('')
      setAnnContent('')
      await onRefresh()
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Resort Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5 text-sky-500" /> System &amp; Policy Settings
            </CardTitle>
            <CardDescription>Configure resort billing rates and cancellation policy</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveSettings} className="space-y-3">
              <div className="space-y-1">
                <Label>Resort Name</Label>
                <Input value={resortName} onChange={(e) => setResortName(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Contact Email</Label>
                  <Input value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Contact Phone</Label>
                  <Input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Address</Label>
                <Input value={address} onChange={(e) => setAddress(e.target.value)} />
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Down Payment %</Label>
                  <Input type="number" value={dpPct} onChange={(e) => setDpPct(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Tax %</Label>
                  <Input type="number" value={taxPct} onChange={(e) => setTaxPct(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Cancel Notice (hrs)</Label>
                  <Input
                    type="number"
                    value={cancelHours}
                    onChange={(e) => setCancelHours(e.target.value)}
                  />
                </div>
              </div>
              <Button type="submit" disabled={savingSettings}>
                {savingSettings ? 'Saving...' : 'Save Resort Settings'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Payment Methods */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-emerald-500" /> Accepted Payment Methods
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {catalog.paymentMethods.map((m) => (
                <div
                  key={m.id}
                  className="liquid-glass-subtle flex items-center justify-between p-3 text-xs"
                >
                  <div>
                    <p className="font-semibold">{m.name}</p>
                    <p className="text-muted-foreground">
                      {m.account_name} • {m.account_number}
                    </p>
                  </div>
                  <Switch
                    checked={m.is_active}
                    onCheckedChange={(v) => togglePaymentMethod(m.id, v)}
                  />
                </div>
              ))}
            </div>

            <form onSubmit={handleAddPaymentMethod} className="space-y-2.5 border-t border-border/50 pt-3">
              <p className="text-xs font-semibold uppercase text-muted-foreground">
                Add New Payment Method
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  placeholder="Method Name (e.g., Maya)"
                  value={pmName}
                  onChange={(e) => setPmName(e.target.value)}
                />
                <Input
                  placeholder="Code (e.g., maya)"
                  value={pmCode}
                  onChange={(e) => setPmCode(e.target.value)}
                />
                <Input
                  placeholder="Account Name"
                  value={pmAccName}
                  onChange={(e) => setPmAccName(e.target.value)}
                />
                <Input
                  placeholder="Account Number"
                  value={pmAccNum}
                  onChange={(e) => setPmAccNum(e.target.value)}
                />
              </div>
              <Input
                placeholder="Payment instructions for guests..."
                value={pmInst}
                onChange={(e) => setPmInst(e.target.value)}
              />
              <Button type="submit" variant="outline" size="sm">
                Add Payment Method
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Announcements & Reviews */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-amber-500" /> Announcements
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handlePostAnnouncement} className="space-y-2.5">
              <div className="grid gap-2 sm:grid-cols-3">
                <Input
                  className="sm:col-span-2"
                  placeholder="Announcement title"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                />
                <Select
                  value={annAudience}
                  onValueChange={(v) => setAnnAudience(v as typeof annAudience)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Everyone</SelectItem>
                    <SelectItem value="customers">Customers</SelectItem>
                    <SelectItem value="staff">Staff Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Textarea
                placeholder="Announcement message..."
                value={annContent}
                onChange={(e) => setAnnContent(e.target.value)}
              />
              <Button type="submit" size="sm">
                Publish Announcement
              </Button>
            </form>
            <div className="space-y-2">
              {catalog.announcements.map((a) => (
                <div key={a.id} className="liquid-glass-subtle p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{a.title}</span>
                    <Badge variant="secondary">{a.audience}</Badge>
                  </div>
                  <p className="mt-1 text-muted-foreground">{a.content}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Star className="h-5 w-5 text-amber-400" /> Customer Reviews
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {catalog.reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reviews submitted yet.</p>
            ) : (
              catalog.reviews.map((rev) => (
                <div key={rev.id} className="liquid-glass-subtle p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{rev.title}</span>
                    <span className="text-amber-500">{'★'.repeat(rev.rating)}</span>
                  </div>
                  <p className="mt-1 text-muted-foreground">{rev.comment}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* System Activity Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-sky-500" /> Audit &amp; Activity Logs
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border/60 uppercase text-muted-foreground">
                <th className="py-2 pr-4">Time</th>
                <th className="py-2 pr-4">Actor</th>
                <th className="py-2 pr-4">Action</th>
                <th className="py-2 pr-4">Entity</th>
                <th className="py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {activityLogs.map((log) => (
                <tr key={log.id} className="border-b border-border/40 last:border-0">
                  <td className="py-2 pr-4 text-muted-foreground">
                    {formatDateTime(log.created_at)}
                  </td>
                  <td className="py-2 pr-4">
                    {log.profiles?.full_name || log.actor_role || 'System'}
                  </td>
                  <td className="py-2 pr-4 font-semibold">{log.action}</td>
                  <td className="py-2 pr-4">{log.entity_type}</td>
                  <td className="py-2 font-mono text-[11px] text-muted-foreground">
                    {JSON.stringify(log.details)}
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
