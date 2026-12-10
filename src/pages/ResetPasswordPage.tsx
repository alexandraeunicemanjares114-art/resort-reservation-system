import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Eye, EyeOff, KeyRound, Waves } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ThemeSwitcher } from '@/features/theme/ThemeSwitcher'

const schema = z
  .object({
    password: z.string().min(8, 'Minimum 8 characters'),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  })

export default function ResetPasswordPage() {
  const navigate = useNavigate()
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  })

  const onSubmit = async (values: z.infer<typeof schema>) => {
    setSaving(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: values.password })
      if (error) throw error
      toast.success('Password updated! Please sign in with your new password.')
      navigate('/login', { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update password')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center p-6">
      <div className="mb-6 flex items-center gap-4">
        <div className="liquid-gradient-ocean flex h-10 w-10 items-center justify-center rounded-2xl">
          <Waves className="h-5 w-5" />
        </div>
        <ThemeSwitcher compact />
      </div>
      <div className="liquid-glass-elevated w-full max-w-md p-6 sm:p-8">
        <h1 className="text-xl font-semibold">Set New Password</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Choose a strong password for your Azure Cove account.
        </p>
        <form onSubmit={form.handleSubmit(onSubmit)} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <Label>New Password</Label>
            <div className="relative">
              <Input
                type={show ? 'text' : 'password'}
                placeholder="Min. 8 characters"
                className="pr-10"
                {...form.register('password')}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                className="absolute right-3 top-2.5 text-muted-foreground"
              >
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {form.formState.errors.password && (
              <p className="text-xs text-rose-500">{form.formState.errors.password.message}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>Confirm Password</Label>
            <Input
              type={show ? 'text' : 'password'}
              placeholder="Repeat password"
              {...form.register('confirm')}
            />
            {form.formState.errors.confirm && (
              <p className="text-xs text-rose-500">{form.formState.errors.confirm.message}</p>
            )}
          </div>
          <Button type="submit" className="w-full" disabled={saving}>
            <KeyRound className="h-4 w-4" />
            {saving ? 'Updating...' : 'Update Password'}
          </Button>
        </form>
      </div>
    </div>
  )
}
