import { useState } from 'react'
import { toast } from 'sonner'
import { ShieldCheck, UserPlus, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import type { Profile, StaffPermission, StaffProfile } from '@/types/database'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'

export interface StaffMemberRow {
  profile: Profile
  staffProfile: StaffProfile | null
  permissions: StaffPermission | null
}

export function OwnerStaffAndUsersManager({
  staffMembers,
  customers,
  onRefresh,
}: {
  staffMembers: StaffMemberRow[]
  customers: Profile[]
  onRefresh: () => Promise<void>
}) {
  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [department, setDepartment] = useState('Front Desk')
  const [position, setPosition] = useState('Resort Associate')
  const [creating, setCreating] = useState(false)

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password || !fullName.trim()) {
      toast.error('Full name, email, and initial password are required.')
      return
    }
    setCreating(true)
    try {
      const { data, error } = await supabase.functions.invoke('create-staff-user', {
        body: {
          email: email.trim(),
          password,
          full_name: fullName.trim(),
          phone: phone.trim() || null,
          department,
          position,
        },
      })
      if (error) throw error
      if (data?.error) throw new Error(data.error)
      toast.success(`Staff account created (${data.employee_code}).`)
      setEmail('')
      setFullName('')
      setPhone('')
      setPassword('')
      await onRefresh()
    } catch (err) {
      toast.error(
        err instanceof Error
          ? `${err.message} (Ensure the 'create-staff-user' Edge Function is deployed on Supabase.)`
          : 'Staff provisioning failed'
      )
    } finally {
      setCreating(false)
    }
  }

  const togglePermission = async (
    staffUserId: string,
    key: keyof Omit<StaffPermission, 'id' | 'staff_user_id' | 'updated_at'>,
    nextValue: boolean
  ) => {
    const { error } = await supabase
      .from('staff_permissions')
      .update({ [key]: nextValue })
      .eq('staff_user_id', staffUserId)
    if (error) toast.error(error.message)
    else {
      toast.success('Staff permissions updated.')
      await onRefresh()
    }
  }

  const toggleUserActive = async (userId: string, nextActive: boolean, isStaff = false) => {
    const { error } = await supabase
      .from('profiles')
      .update({ is_active: nextActive })
      .eq('id', userId)
    if (error) {
      toast.error(error.message)
      return
    }
    if (isStaff) {
      await supabase
        .from('staff_profiles')
        .update({ is_active: nextActive })
        .eq('user_id', userId)
    }
    toast.success(nextActive ? 'Account activated.' : 'Account deactivated.')
    await onRefresh()
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-5 w-5 text-sky-500" /> Provision New Staff Account
          </CardTitle>
          <CardDescription>
            Creates a staff user securely via the Supabase Edge Function without exposing admin keys.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateStaff} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label>Full Name</Label>
              <Input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Staff Email</Label>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Initial Password</Label>
              <Input
                type="password"
                placeholder="Min. 8 chars"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label>Phone</Label>
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Department</Label>
              <Input value={department} onChange={(e) => setDepartment(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Position</Label>
              <Input value={position} onChange={(e) => setPosition(e.target.value)} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <Button type="submit" disabled={creating}>
                {creating ? 'Provisioning...' : 'Create Staff Account'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Staff List & Permission Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-emerald-500" /> Staff Accounts &amp; Granular Permissions
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {staffMembers.length === 0 ? (
            <p className="text-sm text-muted-foreground">No staff members provisioned yet.</p>
          ) : (
            staffMembers.map((member) => {
              const p = member.permissions
              return (
                <div key={member.profile.id} className="liquid-glass-subtle space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{member.profile.full_name}</span>
                        <Badge variant={member.profile.is_active ? 'success' : 'destructive'}>
                          {member.profile.is_active ? 'Active' : 'Deactivated'}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {member.profile.email} • {member.staffProfile?.department} —{' '}
                        {member.staffProfile?.position} ({member.staffProfile?.employee_code})
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={member.profile.is_active ? 'destructive' : 'tropical'}
                      onClick={() =>
                        toggleUserActive(member.profile.id, !member.profile.is_active, true)
                      }
                    >
                      {member.profile.is_active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>

                  {p && (
                    <div className="grid gap-3 border-t border-border/50 pt-3 sm:grid-cols-2 lg:grid-cols-3">
                      {(
                        [
                          ['can_create_reservations', 'Create Reservations'],
                          ['can_verify_payments', 'Verify Payments'],
                          ['can_manage_checkin_checkout', 'Check-In / Check-Out'],
                          ['can_edit_prices', 'Edit Room Prices'],
                          ['can_manage_inquiries', 'Manage Inquiries'],
                          ['can_record_maintenance', 'Record Maintenance'],
                        ] as const
                      ).map(([permKey, label]) => (
                        <div key={permKey} className="flex items-center justify-between text-xs">
                          <span>{label}</span>
                          <Switch
                            checked={p[permKey]}
                            onCheckedChange={(val) =>
                              togglePermission(member.profile.id, permKey, val)
                            }
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </CardContent>
      </Card>

      {/* Customer Accounts */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-sky-500" /> Customer Accounts
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border/60 text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-4">Name</th>
                <th className="py-2 pr-4">Email</th>
                <th className="py-2 pr-4">Phone</th>
                <th className="py-2 pr-4">Status</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id} className="border-b border-border/40 last:border-0">
                  <td className="py-2.5 pr-4 font-medium">{c.full_name || 'Guest'}</td>
                  <td className="py-2.5 pr-4 text-xs">{c.email}</td>
                  <td className="py-2.5 pr-4 text-xs">{c.phone || '—'}</td>
                  <td className="py-2.5 pr-4">
                    <Badge variant={c.is_active ? 'success' : 'destructive'}>
                      {c.is_active ? 'Active' : 'Suspended'}
                    </Badge>
                  </td>
                  <td className="py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => toggleUserActive(c.id, !c.is_active, false)}
                    >
                      {c.is_active ? 'Suspend' : 'Restore'}
                    </Button>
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
