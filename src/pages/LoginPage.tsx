import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Palmtree,
  Phone,
  ShieldCheck,
  Sparkles,
  User,
  Waves,
} from 'lucide-react'
import { supabase, isSupabaseConfigured } from '@/lib/supabase'
import { getDashboardPathForRole, useAuth } from '@/features/authentication/AuthContext'
import { ThemeSwitcher } from '@/features/theme/ThemeSwitcher'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'

const loginSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})

const registerSchema = z
  .object({
    full_name: z.string().min(2, 'Full name is required'),
    email: z.string().email('Please enter a valid email address'),
    phone: z.string().min(7, 'Please enter a valid phone number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string(),
  })
  .refine((d) => d.password === d.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  })

const forgotSchema = z.object({
  email: z.string().email('Enter your registered email address'),
})

type LoginValues = z.infer<typeof loginSchema>
type RegisterValues = z.infer<typeof registerSchema>
type ForgotValues = z.infer<typeof forgotSchema>

export default function LoginPage() {
  const navigate = useNavigate()
  const { user, role, loading } = useAuth()
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>('login')
  const [showPassword, setShowPassword] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const loginForm = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const registerForm = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', phone: '', password: '', confirm_password: '' },
  })

  const forgotForm = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  })

  useEffect(() => {
    if (!loading && user && role) {
      navigate(getDashboardPathForRole(role), { replace: true })
    }
  }, [user, role, loading, navigate])

  const handleLogin = async (values: LoginValues) => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase environment variables are not configured yet.')
      return
    }
    setSubmitting(true)
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: values.email.trim(),
        password: values.password,
      })
      if (error) throw error

      const { data: roleData } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', data.user.id)
        .maybeSingle()

      const detectedRole = (roleData?.role as 'customer' | 'staff' | 'owner' | undefined) ?? 'customer'
      toast.success(`Welcome back! Signed in as ${detectedRole}.`)
      navigate(getDashboardPathForRole(detectedRole), { replace: true })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to sign in')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRegister = async (values: RegisterValues) => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase environment variables are not configured yet.')
      return
    }
    setSubmitting(true)
    try {
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          emailRedirectTo: `${window.location.origin}/login`,
          data: {
            full_name: values.full_name.trim(),
            phone: values.phone.trim(),
          },
        },
      })
      if (error) throw error

      if (data.session) {
        toast.success('Customer account created! Redirecting to your portal.')
        navigate('/customer', { replace: true })
      } else {
        toast.success('Account registered! Check your email to verify your address before signing in.')
        setMode('login')
      }
      registerForm.reset()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  const handleForgotPassword = async (values: ForgotValues) => {
    if (!isSupabaseConfigured) {
      toast.error('Supabase environment variables are not configured yet.')
      return
    }
    setSubmitting(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(values.email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) throw error
      toast.success('Password reset instructions sent to your email.')
      setMode('login')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not send reset email')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="relative flex min-h-screen flex-col justify-between p-4 sm:p-6 lg:p-10">
      {/* Top Floating Bar */}
      <header className="liquid-glass mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-3">
        <div className="flex items-center gap-3">
          <div className="liquid-gradient-ocean flex h-10 w-10 items-center justify-center rounded-2xl">
            <Waves className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight sm:text-base">
              Azure Cove Resort &amp; Sanctuary
            </p>
            <p className="text-xs text-muted-foreground">Centralized Resort Portal</p>
          </div>
        </div>
        <ThemeSwitcher />
      </header>

      {/* Main Centered Grid */}
      <main className="mx-auto my-8 grid w-full max-w-6xl items-center gap-8 lg:grid-cols-12">
        {/* Left Brand Showcase */}
        <section className="space-y-6 lg:col-span-6">
          <Badge variant="aqua" className="px-3 py-1">
            <Sparkles className="h-3.5 w-3.5" />
            Apple-Inspired Liquid Glass Platform
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl lg:text-5xl">
            Coastal Serenity,{' '}
            <span className="bg-gradient-to-r from-ocean-600 via-sky-500 to-teal-500 bg-clip-text text-transparent dark:from-sky-300 dark:via-cyan-300 dark:to-emerald-300">
              Effortlessly Managed.
            </span>
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
            One unified login automatically detects your role—Customer, Staff, or Business Owner—and
            routes you directly to your dedicated workspace with real-time reservations, payments,
            and resort intelligence.
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="liquid-glass-subtle p-4">
              <Palmtree className="mb-2 h-5 w-5 text-emerald-500" />
              <p className="text-sm font-semibold">Customers</p>
              <p className="text-xs text-muted-foreground">
                Book villas, pools, event halls &amp; upload receipts
              </p>
            </div>
            <div className="liquid-glass-subtle p-4">
              <ShieldCheck className="mb-2 h-5 w-5 text-sky-500" />
              <p className="text-sm font-semibold">Resort Staff</p>
              <p className="text-xs text-muted-foreground">
                Verify payments, check-in/out &amp; daily operations
              </p>
            </div>
            <div className="liquid-glass-subtle p-4">
              <Sparkles className="mb-2 h-5 w-5 text-cyan-500" />
              <p className="text-sm font-semibold">Business Owner</p>
              <p className="text-xs text-muted-foreground">
                Full inventory, staff permissions &amp; revenue BI
              </p>
            </div>
          </div>
        </section>

        {/* Right Centralized Auth Card */}
        <section className="lg:col-span-6">
          <div className="liquid-glass-elevated p-6 sm:p-8">
            {!isSupabaseConfigured && (
              <div className="mb-5 flex items-start gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-semibold">Supabase Credentials Required</p>
                  <p className="mt-0.5 opacity-90">
                    Set <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> in{' '}
                    <code>.env.local</code> or Vercel Environment Variables to enable live database
                    authentication.
                  </p>
                </div>
              </div>
            )}

            {mode === 'forgot' ? (
              <div className="space-y-5">
                <div>
                  <h2 className="text-xl font-semibold">Reset Your Password</h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    We will send a secure password recovery link to your email address.
                  </p>
                </div>

                <form onSubmit={forgotForm.handleSubmit(handleForgotPassword)} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="forgot-email">Email Address</Label>
                    <div className="relative">
                      <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="forgot-email"
                        type="email"
                        placeholder="you@example.com"
                        className="pl-10"
                        {...forgotForm.register('email')}
                      />
                    </div>
                    {forgotForm.formState.errors.email && (
                      <p className="text-xs text-rose-500">
                        {forgotForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  <Button type="submit" className="w-full" disabled={submitting}>
                    <KeyRound className="h-4 w-4" />
                    {submitting ? 'Sending link...' : 'Send Recovery Email'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="w-full"
                    onClick={() => setMode('login')}
                  >
                    Back to Sign In
                  </Button>
                </form>
              </div>
            ) : (
              <Tabs
                value={mode}
                onValueChange={(v) => setMode(v as 'login' | 'register')}
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="login">Sign In</TabsTrigger>
                  <TabsTrigger value="register">Customer Sign Up</TabsTrigger>
                </TabsList>

                <TabsContent value="login" className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-semibold">Centralized Account Login</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Customers, Staff, and Business Owners sign in here.
                    </p>
                  </div>

                  <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="login-email">Email Address</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="login-email"
                          type="email"
                          autoComplete="email"
                          placeholder="name@azurecove.resort"
                          className="pl-10"
                          {...loginForm.register('email')}
                        />
                      </div>
                      {loginForm.formState.errors.email && (
                        <p className="text-xs text-rose-500">
                          {loginForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="login-password">Password</Label>
                        <button
                          type="button"
                          onClick={() => setMode('forgot')}
                          className="text-xs font-medium text-primary hover:underline"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <div className="relative">
                        <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="login-password"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="••••••••"
                          className="pl-10 pr-10"
                          {...loginForm.register('password')}
                        />
                        <button
                          type="button"
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPassword((prev) => !prev)}
                          className="absolute right-3 top-2.5 rounded-lg p-1 text-muted-foreground hover:text-foreground"
                        >
                          {showPassword ? (
                            <EyeOff className="h-4 w-4" />
                          ) : (
                            <Eye className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                      {loginForm.formState.errors.password && (
                        <p className="text-xs text-rose-500">
                          {loginForm.formState.errors.password.message}
                        </p>
                      )}
                    </div>

                    <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                      {submitting ? 'Authenticating...' : 'Sign In to Portal'}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="register" className="mt-6 space-y-5">
                  <div>
                    <h2 className="text-xl font-semibold">Create Customer Account</h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Register to reserve villas, swimming pools, event halls, and resort packages.
                    </p>
                  </div>

                  <form onSubmit={registerForm.handleSubmit(handleRegister)} className="space-y-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Full Name</Label>
                      <div className="relative">
                        <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                        <Input
                          id="reg-name"
                          placeholder="Juan Dela Cruz"
                          className="pl-10"
                          {...registerForm.register('full_name')}
                        />
                      </div>
                      {registerForm.formState.errors.full_name && (
                        <p className="text-xs text-rose-500">
                          {registerForm.formState.errors.full_name.message}
                        </p>
                      )}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-email">Email</Label>
                        <div className="relative">
                          <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="reg-email"
                            type="email"
                            placeholder="guest@email.com"
                            className="pl-10"
                            {...registerForm.register('email')}
                          />
                        </div>
                        {registerForm.formState.errors.email && (
                          <p className="text-xs text-rose-500">
                            {registerForm.formState.errors.email.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-phone">Phone Number</Label>
                        <div className="relative">
                          <Phone className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="reg-phone"
                            placeholder="+63 917 000 0000"
                            className="pl-10"
                            {...registerForm.register('phone')}
                          />
                        </div>
                        {registerForm.formState.errors.phone && (
                          <p className="text-xs text-rose-500">
                            {registerForm.formState.errors.phone.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password">Password</Label>
                        <div className="relative">
                          <Input
                            id="reg-password"
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Min. 8 chars"
                            className="pr-9"
                            {...registerForm.register('password')}
                          />
                          <button
                            type="button"
                            aria-label="Toggle password visibility"
                            onClick={() => setShowPassword((p) => !p)}
                            className="absolute right-2.5 top-2.5 text-muted-foreground"
                          >
                            {showPassword ? (
                              <EyeOff className="h-4 w-4" />
                            ) : (
                              <Eye className="h-4 w-4" />
                            )}
                          </button>
                        </div>
                        {registerForm.formState.errors.password && (
                          <p className="text-xs text-rose-500">
                            {registerForm.formState.errors.password.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="reg-confirm">Confirm Password</Label>
                        <Input
                          id="reg-confirm"
                          type={showPassword ? 'text' : 'password'}
                          placeholder="Repeat password"
                          {...registerForm.register('confirm_password')}
                        />
                        {registerForm.formState.errors.confirm_password && (
                          <p className="text-xs text-rose-500">
                            {registerForm.formState.errors.confirm_password.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <Button type="submit" size="lg" variant="tropical" className="w-full" disabled={submitting}>
                      {submitting ? 'Creating Account...' : 'Create Customer Account'}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            )}
          </div>
        </section>
      </main>

      <footer className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>© {new Date().getFullYear()} Azure Cove Resort &amp; Sanctuary. Secured by Supabase RLS.</p>
        <p>Role-based access control active for Customer, Staff &amp; Owner accounts.</p>
      </footer>
    </div>
  )
}
